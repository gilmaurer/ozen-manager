import { invoke } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import type { SavedFile } from "../types";

/** Native "save as" dialog, then writes the file. Null if the user cancelled. */
export async function savePdf(
  defaultName: string,
  bytes: Uint8Array,
): Promise<SavedFile | null> {
  const path = await save({
    defaultPath: defaultName,
    filters: [{ name: "PDF", extensions: ["pdf"] }],
  });
  if (!path) return null;
  const savedPath = await invoke<string>("write_file_bytes", {
    path,
    bytes: Array.from(bytes),
  });
  return { requestedPath: path, savedPath };
}
