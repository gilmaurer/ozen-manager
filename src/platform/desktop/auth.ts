// Desktop sign-in: Google OAuth in the system browser, returning to a
// localhost listener that the Rust side opens.

import { invoke } from "@tauri-apps/api/core";
import { listen, UnlistenFn } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import { supabase } from "../../db/supabase";
import { GOOGLE_SCOPES } from "../googleScopes";

const SILENT_TIMEOUT_MS = 15000;

export const SIGN_IN_HINT = "השלימו את ההתחברות בדפדפן שנפתח.";

/** The token can be renewed without the user clicking anything in the app. */
export const GOOGLE_RENEWAL_NEEDS_CLICK: boolean = false;

/** Sign-in errors are thrown by signInWithGoogle, never carried in the URL. */
export function takeSignInErrorFromUrl(): string | null {
  return null;
}

export async function signInWithGoogle(
  onCleanup: (fn: () => void) => void,
): Promise<void> {
  // 1. Start the loopback listener in Rust.
  const port = await invoke<number>("start_auth_listener");
  const redirectTo = `http://localhost:${port}/auth/callback`;

  // 2. Register one-shot listeners for the auth code (or error).
  const codePromise = new Promise<string>((resolve, reject) => {
    listen<string>("auth-code-received", (ev) => {
      resolve(ev.payload);
    }).then(onCleanup);
    listen<string>("auth-code-error", (ev) => {
      reject(new Error(ev.payload));
    }).then(onCleanup);
  });

  // 3. Ask Supabase for the OAuth URL without letting the webview redirect.
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      skipBrowserRedirect: true,
      scopes: GOOGLE_SCOPES,
      queryParams: {
        access_type: "offline",
        prompt: "consent",
      },
    },
  });
  if (error) throw error;
  if (!data?.url) throw new Error("Supabase did not return an OAuth URL");

  // 4. Open the URL in the system browser.
  await openUrl(data.url);

  // 5. Wait for the loopback to receive the code.
  const code = await codePromise;

  // 6. Exchange for a session. Auth state change will flip the gate.
  const { error: xchgErr } = await supabase.auth.exchangeCodeForSession(code);
  if (xchgErr) throw xchgErr;
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut();
}

export async function currentGoogleToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  return data.session?.provider_token ?? "";
}

/** Re-runs the loopback flow with `prompt=none`. Null if it did not work. */
export async function renewGoogleToken(): Promise<string | null> {
  const unlistenFns: UnlistenFn[] = [];
  try {
    const { data: userData } = await supabase.auth.getUser();
    const email = userData.user?.email ?? undefined;

    const port = await invoke<number>("start_auth_listener");
    const redirectTo = `http://localhost:${port}/auth/callback`;

    let resolveCode: (value: string | null) => void;
    const codePromise = new Promise<string | null>((resolve) => {
      resolveCode = resolve;
    });
    const timer = setTimeout(() => resolveCode(null), SILENT_TIMEOUT_MS);

    unlistenFns.push(
      await listen<string>("auth-code-received", (ev) => {
        clearTimeout(timer);
        resolveCode(ev.payload);
      }),
    );
    unlistenFns.push(
      await listen<string>("auth-code-error", () => {
        clearTimeout(timer);
        resolveCode(null);
      }),
    );

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        skipBrowserRedirect: true,
        scopes: GOOGLE_SCOPES,
        queryParams: {
          prompt: "none",
          ...(email ? { login_hint: email } : {}),
        },
      },
    });
    if (error || !data?.url) return null;

    await openUrl(data.url);

    const code = await codePromise;
    if (!code) return null;

    const { data: sessionData, error: xErr } =
      await supabase.auth.exchangeCodeForSession(code);
    if (xErr) return null;
    return sessionData.session?.provider_token ?? null;
  } catch {
    return null;
  } finally {
    unlistenFns.forEach((fn) => fn());
  }
}
