import type { SavedFile } from "../types";

/** Downloads the file through the browser. */
export async function savePdf(
  defaultName: string,
  bytes: Uint8Array,
): Promise<SavedFile | null> {
  const url = URL.createObjectURL(
    new Blob([bytes as BlobPart], { type: "application/pdf" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = defaultName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser time to start reading the blob before releasing it.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return { requestedPath: defaultName, savedPath: defaultName };
}
