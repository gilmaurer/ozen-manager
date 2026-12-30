import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type { PickedFile } from "../types";

/** Opens the native file picker. Null if the user cancelled. */
export async function pickFile(): Promise<PickedFile | null> {
  const selected = await open({
    multiple: false,
    directory: false,
    filters: [
      {
        name: "קבצים",
        extensions: [
          "pdf",
          "png",
          "jpg",
          "jpeg",
          "heic",
          "webp",
          "doc",
          "docx",
          "xls",
          "xlsx",
        ],
      },
      { name: "כל הקבצים", extensions: ["*"] },
    ],
  });
  if (!selected || Array.isArray(selected)) return null;

  const filePath = selected as string;
  return {
    name: filePath,
    upload: (displayName, accessToken) =>
      invoke<string>("upload_invoice_to_drive", {
        filePath,
        displayName,
        accessToken,
      }),
  };
}

export async function uploadBackup(
  bytes: Uint8Array,
  fileName: string,
  accessToken: string,
): Promise<void> {
  await invoke("drive_backup", {
    xlsxBytes: Array.from(bytes),
    accessToken,
    fileName,
  });
}
