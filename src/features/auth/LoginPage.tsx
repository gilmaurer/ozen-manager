import { useEffect, useRef, useState } from "react";
import {
  SIGN_IN_HINT,
  signInWithGoogle,
  takeSignInErrorFromUrl,
} from "@platform/auth";
import ozenLogo from "../../assets/ozen-logo.png";

export function LoginPage() {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(takeSignInErrorFromUrl);
  const cleanupRef = useRef<(() => void)[]>([]);

  useEffect(() => {
    return () => {
      cleanupRef.current.forEach((fn) => fn());
      cleanupRef.current = [];
    };
  }, []);

  async function handleSignIn() {
    setSubmitting(true);
    setError(null);
    try {
      await signInWithGoogle((fn) => cleanupRef.current.push(fn));
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      setSubmitting(false);
    }
  }

  return (
    <div className="login-screen">
      <div className="login-card">
        <img src={ozenLogo} alt="Ozen" className="login-logo" />
        <h1>אוזן</h1>
        <p className="muted">ניהול מועדון</p>
        <button
          className="btn"
          onClick={handleSignIn}
          disabled={submitting}
        >
          {submitting ? "ממתין להתחברות…" : "התחבר עם Google"}
        </button>
        {submitting && (
          <p className="muted" style={{ marginTop: 16, fontSize: 12 }}>
            {SIGN_IN_HINT}
          </p>
        )}
        {error && <div className="login-error">{error}</div>}
      </div>
    </div>
  );
}
