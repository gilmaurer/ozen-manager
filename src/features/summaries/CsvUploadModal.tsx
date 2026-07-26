import { useState } from "react";
import { Modal } from "../../components/Modal";
import { parseTicketCsv, ParseResult } from "./parseTicketCsv";
import {
  replacePresaleTickets,
  round2,
  TICKET_SOURCES,
  TicketSourceConfig,
} from "./summariesRepo";

interface Props {
  open: boolean;
  summaryId: number;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}

export function CsvUploadModal({ open, summaryId, onClose, onSaved }: Props) {
  const [source, setSource] = useState<TicketSourceConfig>(TICKET_SOURCES[0]);
  const [file, setFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<ParseResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const showCommission = source.commissionRate > 0;
  const rowCommission = (price: number, quantity: number) =>
    round2(price * quantity * source.commissionRate);

  async function parseWith(f: File, src: TicketSourceConfig) {
    setParsing(true);
    setError(null);
    setResult(null);
    try {
      const r = await parseTicketCsv(f, src);
      setResult(r);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setParsing(false);
    }
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f);
    await parseWith(f, source);
  }

  async function handleSourceChange(src: TicketSourceConfig) {
    setSource(src);
    if (file) await parseWith(file, src);
  }

  async function handleConfirm() {
    if (!result) return;
    setSaving(true);
    setError(null);
    try {
      await replacePresaleTickets(summaryId, result.rows, source);
      await onSaved();
      handleCloseReset();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  function handleCloseReset() {
    setSource(TICKET_SOURCES[0]);
    setFile(null);
    setResult(null);
    setError(null);
    onClose();
  }

  return (
    <Modal open={open} title="העלאת CSV של כרטיסים" onClose={handleCloseReset}>
      <div className="form-row single">
        <div>
          <label>מקור</label>
          <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
            {TICKET_SOURCES.map((s) => (
              <label
                key={s.key}
                style={{
                  display: "flex",
                  gap: 6,
                  alignItems: "center",
                  fontWeight: "normal",
                }}
              >
                <input
                  type="radio"
                  name="csv-source"
                  checked={source.key === s.key}
                  onChange={() => handleSourceChange(s)}
                  disabled={parsing || saving}
                />
                <span dir="auto">{s.label}</span>
              </label>
            ))}
          </div>
        </div>
      </div>
      <div className="form-row single">
        <div>
          <label>בחר קובץ CSV</label>
          <input
            type="file"
            accept=".csv,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={handleFile}
            disabled={parsing || saving}
          />
        </div>
      </div>

      {parsing && <div className="empty">מעבד…</div>}

      {result && (
        <>
          {result.warning && (
            <div className="empty" style={{ color: "var(--warn)" }}>
              {result.warning}
            </div>
          )}
          <div
            className="muted"
            style={{ marginBottom: 8, fontSize: 13 }}
            dir="ltr"
          >
            {result.totalTickets} tickets · {result.totalRevenue.toFixed(2)} ₪
            {showCommission && (
              <>
                {" · "}
                commission{" "}
                {result.rows
                  .reduce((s, r) => s + rowCommission(r.price, r.quantity), 0)
                  .toFixed(2)}{" "}
                ₪
              </>
            )}
            {result.skippedCount > 0 ? ` · ${result.skippedCount} skipped` : ""}
          </div>
          {result.rows.length === 0 ? (
            <div className="empty">לא נמצאו שורות תקפות.</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>מחיר</th>
                  <th>כמות</th>
                  {showCommission && (
                    <th>עמלה ({Math.round(source.commissionRate * 100)}%)</th>
                  )}
                  <th>סה"כ</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((r) => (
                  <tr key={r.price}>
                    <td dir="ltr" style={{ textAlign: "start" }}>
                      {r.price.toFixed(2)} ₪
                    </td>
                    <td dir="ltr" style={{ textAlign: "start" }}>
                      {r.quantity}
                    </td>
                    {showCommission && (
                      <td dir="ltr" style={{ textAlign: "start" }}>
                        {rowCommission(r.price, r.quantity).toFixed(2)} ₪
                      </td>
                    )}
                    <td dir="ltr" style={{ textAlign: "start" }}>
                      {(r.price * r.quantity).toFixed(2)} ₪
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}

      {error && <div className="login-error">{error}</div>}

      <div className="modal-actions">
        <button
          className="btn btn-secondary"
          onClick={handleCloseReset}
          disabled={saving}
        >
          ביטול
        </button>
        <button
          className="btn"
          onClick={handleConfirm}
          disabled={!result || result.rows.length === 0 || saving}
        >
          {saving ? "שומר…" : "אישור והחלפה"}
        </button>
      </div>
    </Modal>
  );
}
