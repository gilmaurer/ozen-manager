import { pickFile } from "@platform/drive";
import { withFreshProviderToken } from "./googleReauth";

// Opens the file picker. On selection, uploads the file to the shared
// Drive folder using the signed-in user's OAuth access token (drive.file
// scope). Returns the Drive webViewLink, or null if the user cancelled.
// Throws on any error. Refreshes an expired Google token and
// retries once.
async function pickAndUploadToDrive(
  filenamePrefix: string,
  eventName: string,
  eventDate: string,
): Promise<string | null> {
  const file = await pickFile();
  if (!file) return null;

  const ext = (file.name.split(".").pop() ?? "bin").toLowerCase();
  const safe = (eventName || "event").replace(/[\\/:*?"<>|]/g, "_");
  const displayName = `${filenamePrefix}_${safe}_${eventDate}.${ext}`;

  return withFreshProviderToken((token) => file.upload(displayName, token));
}

export function pickAndUploadInvoice(
  eventName: string,
  eventDate: string,
): Promise<string | null> {
  return pickAndUploadToDrive("חשבונית", eventName, eventDate);
}

export function pickAndUploadPaymentProof(
  eventName: string,
  eventDate: string,
): Promise<string | null> {
  return pickAndUploadToDrive("אישור_תשלום", eventName, eventDate);
}
