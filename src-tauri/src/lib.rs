mod auth_loopback;
mod drive_backup;
mod drive_upload;

/// Writes `bytes` to `path`. Returns the path actually written.
///
/// On Windows, overwriting a file that is currently open in another program
/// (a PDF viewer, Explorer's preview pane, ...) fails with
/// `ERROR_SHARING_VIOLATION` (os error 32). In that case we fall back to a
/// suffixed name — "name (2).pdf", "name (3).pdf", ... — so the export still
/// succeeds, and return the name we ended up using so the caller can tell the
/// user where the file landed.
#[tauri::command]
fn write_file_bytes(path: String, bytes: Vec<u8>) -> Result<String, String> {
    use std::path::Path;

    match std::fs::write(&path, &bytes) {
        Ok(()) => return Ok(path),
        // Only the sharing violation is recoverable; anything else is a real error.
        Err(e) if e.raw_os_error() != Some(32) => return Err(e.to_string()),
        Err(_) => {}
    }

    let p = Path::new(&path);
    let parent = p.parent();
    let stem = p.file_stem().and_then(|s| s.to_str()).unwrap_or("file");
    let ext = p.extension().and_then(|s| s.to_str());

    for n in 2..=99 {
        let name = match ext {
            Some(ext) => format!("{stem} ({n}).{ext}"),
            None => format!("{stem} ({n})"),
        };
        let candidate = match parent {
            Some(dir) => dir.join(&name),
            None => Path::new(&name).to_path_buf(),
        };
        match std::fs::write(&candidate, &bytes) {
            Ok(()) => return Ok(candidate.to_string_lossy().into_owned()),
            Err(e) if e.raw_os_error() == Some(32) => continue,
            Err(e) => return Err(e.to_string()),
        }
    }

    Err("כל שמות הקבצים החלופיים תפוסים — סגרו את הקובץ הפתוח ונסו שוב".to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .invoke_handler(tauri::generate_handler![
            drive_backup::drive_backup,
            drive_upload::upload_invoice_to_drive,
            auth_loopback::start_auth_listener,
            write_file_bytes,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
