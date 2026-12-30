// Drive uploads straight from the browser. Mirrors src-tauri/src/drive_upload.rs
// and drive_backup.rs: same folders, same metadata, same mime rules. If a
// folder id changes there, change it here too.

import type { PickedFile } from "../types";

const INVOICE_FOLDER_ID = "1uKHhbLZwxrHqx7dMXi31nyH53xkXrZHV";
const BACKUP_FOLDER_ID = "1Sqs6KC8pjrjbwmNuoPpqTQBIeOehM76b";
const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const MIME_BY_EXT: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  heic: "image/heic",
  webp: "image/webp",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: XLSX_MIME,
};

function mimeFromName(name: string): string {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  return MIME_BY_EXT[ext] ?? "application/octet-stream";
}

async function createDriveFile(args: {
  folderId: string;
  name: string;
  mime: string;
  content: Blob;
  accessToken: string;
}): Promise<{ webViewLink?: string }> {
  const boundary = `ozen_${crypto.randomUUID()}`;
  const metadata = JSON.stringify({
    name: args.name,
    parents: [args.folderId],
  });
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`,
    `--${boundary}\r\nContent-Type: ${args.mime}\r\n\r\n`,
    args.content,
    `\r\n--${boundary}--`,
  ]);

  let res: Response;
  try {
    res = await fetch(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${args.accessToken}`,
          "Content-Type": `multipart/related; boundary=${boundary}`,
        },
        body,
      },
    );
  } catch {
    throw new Error("אין חיבור ל-Google Drive. בדקו את האינטרנט ונסו שוב.");
  }

  if (res.status === 403 || res.status === 404) {
    console.error("drive upload failed", res.status, await res.text());
    throw new Error(
      `לחשבון Google שלך אין הרשאה לשמור בתיקייה ב-Drive (שגיאה ${res.status}).`,
    );
  }
  if (!res.ok) {
    // googleReauth.ts#isAuthError looks for the 401 in this message.
    throw new Error(`drive upload ${res.status}: ${await res.text()}`);
  }
  return res.json();
}

/**
 * Opens the browser's file picker. Null if the user cancelled. Must be called
 * directly from a click: browsers ignore input.click() otherwise.
 */
export function pickFile(): Promise<PickedFile | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept =
      "application/pdf,image/*,.pdf,.png,.jpg,.jpeg,.heic,.webp,.doc,.docx,.xls,.xlsx";
    input.style.display = "none";
    const finish = (file: File | null) => {
      input.remove();
      resolve(file ? toPickedFile(file) : null);
    };
    input.addEventListener("change", () => finish(input.files?.[0] ?? null));
    input.addEventListener("cancel", () => finish(null));
    // iOS Safari only opens the picker for inputs that are in the document.
    document.body.appendChild(input);
    input.click();
  });
}

function toPickedFile(file: File): PickedFile {
  return {
    name: file.name,
    upload: async (displayName, accessToken) => {
      const created = await createDriveFile({
        folderId: INVOICE_FOLDER_ID,
        name: displayName,
        mime: mimeFromName(file.name),
        content: file,
        accessToken,
      });
      if (!created.webViewLink) {
        throw new Error("הקובץ עלה ל-Drive אבל לא התקבל קישור אליו.");
      }
      return created.webViewLink;
    },
  };
}

export async function uploadBackup(
  bytes: Uint8Array,
  fileName: string,
  accessToken: string,
): Promise<void> {
  await createDriveFile({
    folderId: BACKUP_FOLDER_ID,
    name: fileName,
    mime: XLSX_MIME,
    content: new Blob([bytes as BlobPart]),
    accessToken,
  });
}
