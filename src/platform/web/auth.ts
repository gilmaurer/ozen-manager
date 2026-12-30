// Website sign-in: an ordinary full-page redirect to Google and back.
//
// Google returns to `<origin>/?code=...`. The code is in the query string and
// HashRouter only uses the part after `#`, so the two don't collide.
// supabase-js exchanges the code while the client is created
// (detectSessionInUrl) and removes it from the address bar.

import { supabase } from "../../db/supabase";
import { GOOGLE_SCOPES } from "../googleScopes";

export { currentGoogleToken, renewGoogleToken } from "./googleRenewal";

export const SIGN_IN_HINT = "מעבירים אתכם להתחברות ב-Google…";

/**
 * Browsers only open the Google window from a click, so renewal shows a dialog
 * (GoogleRenewalDialog) and background jobs must not start it.
 */
export const GOOGLE_RENEWAL_NEEDS_CLICK: boolean = true;

let signInError: string | null | undefined;

/**
 * Called when the login page shows. If we came back from Google and are still
 * signed out, something failed: returns what to tell the user and cleans the
 * URL. Remembers its answer, since the URL is only readable once.
 */
export function takeSignInErrorFromUrl(): string | null {
  if (signInError !== undefined) return signInError;
  const url = new URL(window.location.href);
  const hash = new URLSearchParams(url.hash.replace(/^#\/?/, ""));
  const get = (key: string) => url.searchParams.get(key) ?? hash.get(key);

  signInError = null;
  if (get("error") || get("error_description")) {
    console.error("sign-in failed", get("error"), get("error_description"));
    signInError =
      get("error") === "access_denied"
        ? "ההתחברות בוטלה או שלחשבון הזה אין אישור להתחבר."
        : "ההתחברות נכשלה. נסו שוב.";
  } else if (url.searchParams.has("code")) {
    signInError = "ההתחברות לא הושלמה. נסו שוב.";
  }
  if (signInError) window.history.replaceState(null, "", url.pathname);
  return signInError;
}

/** Leaves the page. Settles only if the user comes back without signing in. */
export async function signInWithGoogle(
  onCleanup: (fn: () => void) => void,
): Promise<void> {
  // The browser's Back button can restore this page exactly as it was left,
  // with the button still disabled.
  const cameBack = new Promise<never>((_, reject) => {
    const onPageShow = (ev: PageTransitionEvent) => {
      if (ev.persisted) reject(new Error("ההתחברות לא הושלמה. נסו שוב."));
    };
    window.addEventListener("pageshow", onPageShow);
    onCleanup(() => window.removeEventListener("pageshow", onPageShow));
  });

  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}/`,
      scopes: GOOGLE_SCOPES,
      // No access_type=offline: the site never uses a Google refresh token, so
      // don't leave one in the browser's storage.
      queryParams: { prompt: "select_account" },
    },
  });
  if (error) throw error;
  await cameBack;
}

/** Signs out this browser only; the user's desktop app stays signed in. */
export async function signOut(): Promise<void> {
  await supabase.auth.signOut({ scope: "local" });
}
