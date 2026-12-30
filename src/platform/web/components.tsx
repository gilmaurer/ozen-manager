import type { ReactNode } from "react";

export { GoogleRenewalDialog } from "./GoogleRenewalDialog";

// The website is always the latest deployed version, so the updater is inert.
export function UpdaterProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function UpdateBanner() {
  return null;
}

export function UpdateCheckButton() {
  return null;
}
