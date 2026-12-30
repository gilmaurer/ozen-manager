// Renews the Google access token (~1 hour lifetime) without leaving the page,
// so nothing the user has typed is lost.
//
// renewGoogleToken() opens GoogleRenewalDialog. Its button opens a small window
// that goes through Google and lands on public-web/google-connected.html, which
// hands the auth code back through localStorage and closes itself. We don't use
// window.opener or popup.closed: Google's pages can sever that link.
//
// The code is exchanged by a throwaway Supabase client. The app's own session
// is never touched, so picking another Google account in the window can't
// silently switch users.

import { createClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL, supabase } from "../../db/supabase";
import { GOOGLE_SCOPES } from "../googleScopes";

// Also written in public-web/google-connected.html.
const RESULT_KEY = "ozen.googleRenewal";

export interface RenewalRequest {
  userId: string;
  email: string;
  done: (token: string) => void;
  cancel: () => void;
}

let request: RenewalRequest | null = null;
const listeners = new Set<() => void>();

function setRequest(next: RenewalRequest | null) {
  request = next;
  listeners.forEach((fn) => fn());
}

export function subscribeToRenewal(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getRenewalRequest(): RenewalRequest | null {
  return request;
}

/** Kept in memory only, and only ever used for the user it belongs to. */
let renewed: { userId: string; token: string } | null = null;

export async function currentGoogleToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  if (renewed && renewed.userId === data.session?.user.id) return renewed.token;
  return data.session?.provider_token ?? "";
}

export async function renewGoogleToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) return null;

  return new Promise<string>((resolve, reject) => {
    setRequest({
      userId: user.id,
      email: user.email ?? "",
      done: (token) => {
        renewed = { userId: user.id, token };
        setRequest(null);
        resolve(token);
      },
      cancel: () => {
        setRequest(null);
        reject(new Error("החיבור ל-Google לא חודש, ולכן הפעולה לא בוצעה."));
      },
    });
  });
}

interface WindowResult {
  code: string | null;
  error: string | null;
}

function waitForWindow(signal: AbortSignal): Promise<WindowResult> {
  return new Promise((resolve, reject) => {
    const check = () => {
      const raw = localStorage.getItem(RESULT_KEY);
      if (!raw) return;
      localStorage.removeItem(RESULT_KEY);
      stop();
      resolve(JSON.parse(raw) as WindowResult);
    };
    const onAbort = () => {
      stop();
      reject(new DOMException("aborted", "AbortError"));
    };
    const stop = () => {
      window.removeEventListener("storage", check);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
      signal.removeEventListener("abort", onAbort);
    };
    window.addEventListener("storage", check);
    // Phones pause background tabs, which can miss the storage event.
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    signal.addEventListener("abort", onAbort);
    if (signal.aborted) onAbort();
  });
}

/**
 * Runs one attempt in an already opened window and returns the new token.
 * Throws with a Hebrew message, or an AbortError if `signal` fired.
 */
export async function renewInWindow(
  popup: Window,
  { userId, email }: RenewalRequest,
  signal: AbortSignal,
): Promise<string> {
  const failed = "החיבור ל-Google נכשל. נסו שוב.";
  const client = createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: {
      flowType: "pkce",
      detectSessionInUrl: false,
      persistSession: false,
      autoRefreshToken: false,
      storageKey: "ozen.google-renewal",
    },
  });

  localStorage.removeItem(RESULT_KEY);
  // No `prompt`: Google closes the loop by itself when the user is still signed
  // in, and shows its own sign-in screen when they are not.
  const { data, error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}/google-connected.html`,
      skipBrowserRedirect: true,
      scopes: GOOGLE_SCOPES,
      queryParams: email ? { login_hint: email } : {},
    },
  });
  if (error || !data?.url) {
    popup.close();
    throw new Error(failed);
  }
  popup.location.replace(data.url);

  const result = await waitForWindow(signal);
  if (!result.code) {
    console.error("google renewal failed", result.error);
    throw new Error(failed);
  }

  const { data: exchanged, error: exchangeError } =
    await client.auth.exchangeCodeForSession(result.code);
  // Only the Google token was needed; don't leave an extra Supabase session.
  void client.auth.signOut({ scope: "local" });
  if (exchangeError || !exchanged.session?.provider_token) {
    console.error("google renewal exchange failed", exchangeError);
    throw new Error(failed);
  }
  if (exchanged.session.user.id !== userId) {
    throw new Error(
      `נבחר חשבון Google אחר. יש לבחור את החשבון שאיתו התחברתם למערכת: ${email}`,
    );
  }
  return exchanged.session.provider_token;
}
