import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Modal } from "../../components/Modal";
import {
  getRenewalRequest,
  RenewalRequest,
  renewInWindow,
  subscribeToRenewal,
} from "./googleRenewal";

export function GoogleRenewalDialog() {
  const request = useSyncExternalStore(subscribeToRenewal, getRenewalRequest);
  if (!request) return null;
  // Portal to the end of <body> so it sits above an already open form modal.
  return createPortal(<RenewalPrompt request={request} />, document.body);
}

function RenewalPrompt({ request }: { request: RenewalRequest }) {
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const attemptRef = useRef<AbortController | null>(null);

  useEffect(() => () => attemptRef.current?.abort(), []);

  async function handleConnect() {
    attemptRef.current?.abort();
    const attempt = new AbortController();
    attemptRef.current = attempt;
    setError(null);

    // Must run before any await, or the browser treats it as an unasked popup.
    const popup = window.open("", "_blank", "popup,width=520,height=680");
    if (!popup) {
      setWaiting(false);
      setError(
        "הדפדפן חסם את החלון של Google. אשרו חלונות קופצים לאתר הזה (בדרך כלל בסמל שליד שורת הכתובת) ולחצו שוב.",
      );
      return;
    }

    setWaiting(true);
    try {
      request.done(await renewInWindow(popup, request, attempt.signal));
    } catch (e) {
      if (attempt.signal.aborted) return;
      setWaiting(false);
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <Modal open title="חידוש החיבור ל-Google" onClose={request.cancel}>
      <p style={{ marginTop: 0 }}>
        החיבור לחשבון Google פג, וצריך לחדש אותו כדי להמשיך. ייפתח חלון קטן
        שייסגר לבד. מה שמילאתם נשאר על המסך.
      </p>
      <p className="muted" dir="ltr" style={{ textAlign: "center" }}>
        {request.email}
      </p>
      {waiting && (
        <p className="muted">
          ממתינים ל-Google… אם החלון נסגר לפני שסיימתם, לחצו על ״פתיחת החלון
          שוב״.
        </p>
      )}
      {error && (
        <div className="login-error" role="alert">
          {error}
        </div>
      )}
      <div className="modal-actions">
        <button className="btn btn-secondary" onClick={request.cancel}>
          ביטול
        </button>
        <button className="btn" onClick={handleConnect}>
          {waiting ? "פתיחת החלון שוב" : "חידוש החיבור"}
        </button>
      </div>
    </Modal>
  );
}
