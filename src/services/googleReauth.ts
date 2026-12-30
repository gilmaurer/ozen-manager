// Helpers to transparently refresh the Google OAuth provider token.
//
// Google access tokens expire after ~1 hour. Supabase does NOT auto-refresh
// the `provider_token` on its own session refresh cycle, so Drive / Gmail
// calls start returning 401 an hour after sign-in.
//
// How a new token is obtained differs per platform (see src/platform/):
//   desktop — re-runs the loopback OAuth flow with `prompt=none`, no dialogs.
//             Null if it failed (user signed out of Google in the browser,
//             timeout, etc.).
//   web     — asks the user to click, then uses a small Google window. Throws a
//             Hebrew message if the user cancelled.
//
// withFreshProviderToken() is a convenience wrapper: runs the given
// operation with the current token, and on 401 refreshes once and retries.

import {
  currentGoogleToken,
  GOOGLE_RENEWAL_NEEDS_CLICK,
  renewGoogleToken,
} from "@platform/auth";

/** A background job needs a new token, but only a click can get one (web). */
export class GoogleClickNeededError extends Error {}

let inFlight: Promise<string | null> | null = null;

function refreshGoogleToken(background: boolean): Promise<string | null> {
  if (background && GOOGLE_RENEWAL_NEEDS_CLICK) {
    return Promise.reject(new GoogleClickNeededError());
  }
  if (inFlight) return inFlight;
  inFlight = renewGoogleToken().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

export function isAuthError(e: unknown): boolean {
  const msg =
    typeof e === "string"
      ? e
      : (e as { message?: string })?.message ?? String(e);
  return (
    /\b401\b/.test(msg) ||
    /unauthorized/i.test(msg) ||
    msg.includes("missing Google access token")
  );
}

export async function withFreshProviderToken<T>(
  run: (token: string) => Promise<T>,
  { background = false }: { background?: boolean } = {},
): Promise<T> {
  let token = await currentGoogleToken();

  if (!token) {
    const fresh = await refreshGoogleToken(background);
    if (!fresh) throw new Error("missing Google access token");
    token = fresh;
  }

  try {
    return await run(token);
  } catch (e) {
    if (!isAuthError(e)) throw e;
    const fresh = await refreshGoogleToken(background);
    if (!fresh) throw e;
    return await run(fresh);
  }
}
