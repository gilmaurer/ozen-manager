/** A file the user picked, plus the platform's way of sending it to Drive. */
export interface PickedFile {
  /** File name or full path; only its extension is used. */
  name: string;
  /** Uploads to the shared invoices folder and returns the Drive webViewLink. */
  upload: (displayName: string, accessToken: string) => Promise<string>;
}

export interface SavedFile {
  /** The path (or, on the web, file name) that was asked for. */
  requestedPath: string;
  /** The path actually written. On desktop it differs from requestedPath when
   *  the picked file was locked (open elsewhere) and we fell back to a
   *  suffixed name. */
  savedPath: string;
}
