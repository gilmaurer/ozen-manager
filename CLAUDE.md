# CLAUDE.md — ozen-manager

Project context for future Claude Code sessions working in this repo.

## What this is
Desktop app for night club management (events, dashboard, staff, shifts, producers). Multi-user (3–4 users signing in with their own Google account), cross-platform (macOS + Windows via Tauri). Data lives in Supabase; the app needs an internet connection to open.

## Stack
- **Shell:** Tauri v2 (Rust)
- **UI:** React 18 + TypeScript + Vite + react-router-dom (HashRouter)
- **DB + Auth:** Supabase (Postgres + Google OAuth). `@supabase/supabase-js` on the frontend; schema + RLS policies live in the Supabase project (not in migrations).
- **Deep-linking:** `@tauri-apps/plugin-deep-link` — OAuth redirects come back to the app via the `ozen-manager://` custom scheme.
- **No state library** (Redux/Zustand). Pages hold their own state + call repos directly.
- **No test framework yet.** Add when domain stabilizes.

## File layout conventions
- Per-feature folder under `src/features/<name>/` containing `Page.tsx`, `Form.tsx`, and `repo.ts`.
- Shared UI primitives under `src/components/` (keep small — `Modal`, `StatusBadge`).
- All Supabase access goes through `src/db/supabase.ts` → `supabase` client. Repos in `*/repo.ts` wrap calls in `withRetry()` from `src/services/network.ts`.
- Row types in `src/db/types.ts`. Keep DB row shape and TS type in lock-step when the Supabase schema changes.

## Desktop and web from one codebase
- The same React app ships as the Tauri desktop app (`npm run build` → `dist/`) and as a website (`npm run build:web` → `dist-web/`, Cloudflare Workers static assets via `wrangler.jsonc`).
- Platform differences live only in `src/platform/desktop/` and `src/platform/web/`, imported as `@platform/*`. See `src/platform/README.md`. Never import `@tauri-apps/*` elsewhere (exception: `src/features/updates/`, desktop-only).
- Setup and go-live steps for the website: `docs/web/README.he.md`.

## Language convention (important)
- UI chrome is **Hebrew**. HTML root is `<html lang="he" dir="rtl">`.
- User-entered values may be Hebrew, English, or mixed — any component rendering a user value adds `dir="auto"` and the `.row-value` class (which sets `unicode-bidi: plaintext`). Same for form `<input>` / `<textarea>` fields holding user text.
- When adding new UI, all new labels/headers/buttons should be in Hebrew.
- Dates/times formatted with `Intl.DateTimeFormat("he-IL", ...)` via `src/utils/format.ts`. Use those helpers — do not build date strings ad-hoc.

## Domain vocabulary (Hebrew ↔ DB)
| UI (Hebrew)    | Code / DB            | Notes |
|----------------|----------------------|-------|
| אירוע           | `events` table       | A scheduled party/show. 7-state lifecycle `status`. |
| מפיק            | `producers` table    | First-class entity. Events FK `producer_id` with `ON DELETE RESTRICT`. |
| צוות            | `staff` table        | People who work shifts. `active: boolean`. |
| משמרת           | `shifts` table       | Joins an event to a staff member with optional times + position. |
| לוח בקרה        | `DashboardPage`      | Upcoming events (14d) + today's shifts. |
| תפקיד           | `staff.role` or `shifts.position` | Role label. |

## Datetime storage
- `events.date` → Postgres `DATE` (`YYYY-MM-DD`, no time).
- `shifts.starts_at` / `ends_at` → Postgres `TIMESTAMPTZ`; Supabase returns ISO-8601 strings.
- `utils/format.ts#fromInputLocal` / `#toInputLocal` still handle `<input type="datetime-local">` ↔ storage.
- Display helpers: `formatDateTime`, `formatDate`, `formatTime` — all `he-IL`.

## Env vars (not committed)
`.env` at repo root:
```
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...
```
Anon / publishable keys are safe to embed in client apps — RLS protects the data.

## Supabase schema + RLS
Schema was loaded once via the Supabase SQL editor (see `/Users/gil.maurer/.claude/plans/how-can-i-ran-async-twilight.md` for the original block). User allowlist lives in a SQL function `public.is_allowed_user()` — to add or remove a user, edit that function in the Supabase SQL editor. The RLS policies on all four tables delegate to it.

Adding a column or table: run the `ALTER TABLE` / `CREATE TABLE` directly in the Supabase SQL editor. Update `src/db/types.ts` to match. No client-side migration files anymore.

**For any new table in `public`**, the `CREATE TABLE` block must also include explicit grants, RLS, and policies — otherwise the table is invisible to `supabase-js`. As of Oct 30, 2026 Supabase no longer auto-grants `public` tables to the Data API roles; if a grant is missing, PostgREST returns error `42501` with the exact GRANT to apply. (Existing tables keep their grants — this only matters when adding new ones.) Pattern:

```sql
-- Grants per role
grant select                          on public.your_table to anon;
grant select, insert, update, delete  on public.your_table to authenticated;
grant select, insert, update, delete  on public.your_table to service_role;

-- Enable RLS
alter table public.your_table enable row level security;

-- Policies — delegate to the existing allowlist function
create policy "allowed users can read"  on public.your_table for select to authenticated using (public.is_allowed_user());
create policy "allowed users can write" on public.your_table for all    to authenticated using (public.is_allowed_user()) with check (public.is_allowed_user());
```

`summary_tickets.source_type` (`internal` | `external`) records **who collected the money**, not who sold the ticket. `internal` = the club holds the cash (its own site, GoOut, box office) — the historical behaviour and the default for every existing row. `external` = a presale row sold on another site whose money went straight to the producer. The club still earns its full deal share of external sales (they stay in the ticket base); the producer's payable is netted down by the external cash they already hold, and when that flips the balance the producer owes the club the difference. The one calculation lives in `src/features/summaries/settlement.ts#computeSettlement` — the summary page, the producer PDF/email and the payments page all call it. Do not re-derive the settlement formula anywhere else.

`event_forecasts` holds frozen prediction snapshots — one per event, written the first time `freezeForecast` is called (`src/features/forecast/forecastsRepo.ts`). The summary page calls `freezeForecast` on mount; once a row exists it is never overwritten, so edits to source summaries do not ripple through to forecasts that already used them.

## Auth flow (desktop)
On the web, sign-in is a normal redirect back to `/?code=...` (`src/platform/web/auth.ts`).

- First launch: `AuthGate` (`src/features/auth/AuthGate.tsx`) shows `LoginPage` — one "התחבר עם Google" button.
- Click → Rust opens a localhost loopback listener (`start_auth_listener` in `src-tauri/src/auth_loopback.rs`), frontend asks Supabase for an OAuth URL with `redirectTo: http://localhost:<port>/auth/callback`, `skipBrowserRedirect: true`, and `access_type=offline` + `prompt=consent`. System browser opens; Google returns to the loopback; the captured code is exchanged via `supabase.auth.exchangeCodeForSession`.
- Session persists in localStorage. Sign out via the sidebar user chip.

### Google token refresh
Google `provider_token`s expire after ~1 hour and Supabase does not auto-refresh them. Drive / Gmail calls must go through `withFreshProviderToken()` from `src/services/googleReauth.ts` — it runs the given operation with the current token, and on 401 silently re-runs the loopback OAuth flow with `prompt=none` + `login_hint` to mint a fresh token without showing any dialogs (assuming Google still has an active session in the default browser), then retries once. If the silent refresh fails (user signed out of Google, timeout, etc.), the underlying error surfaces so the caller can fall back to an interactive re-login message.

On the web a new token needs a click (popup rules), so `withFreshProviderToken()` shows `GoogleRenewalDialog` and a small Google window; the page never reloads. Background jobs pass `{ background: true }` so they never open it.

Both `src/services/driveUpload.ts` (invoice upload) and `src/services/backup.ts` (nightly xlsx export) use this wrapper — any new code that invokes a Tauri command expecting a Google access token should too.

## Network resilience
- No true offline — the app needs net to open.
- Brief drops handled by `src/services/network.ts#withRetry` (1s/3s/10s/30s backoff for `fetch`-level errors; non-network errors rethrow immediately).
- Every repo mutator wraps in `withRetry`.
- `<OfflineBanner>` in `App.tsx` reads `navigator.onLine` and shows a sticky banner when the OS reports no network.

## Running
- Dev: `npm run tauri dev` (rebuilds Rust on first run — slow; subsequent runs are fast).
- Prod build: `npm run tauri build`.
- Website: `npm run dev:web` (http://localhost:1430), `npm run build:web`.
- Clear local session: sign out via the UI button, or clear site data for the app's web view.

## Drive backup (admin-only, auto + manual)
The app exports the full DB as `ozen-manager.xlsx` to a shared Google Drive folder (hardcoded folder id `1Sqs6KC8pjrjbwmNuoPpqTQBIeOehM76b` in `src-tauri/src/drive_backup.rs`). Uses the **signed-in user's own Google OAuth token** (drive.file scope) — service accounts don't work for regular Drive folders because they have no storage quota (`storageQuotaExceeded` 403).

Gated to admins (see `src/features/auth/useIsAdmin.ts`, `ADMIN_EMAILS`): only those accounts see the sidebar button and run the auto-job. This guarantees a single authoritative `ozen-manager.xlsx` file rather than one per user — the drive.file scope would otherwise prevent users from seeing each other's creations.

Two triggers:
- **Manual**: sidebar footer button.
- **Auto every 24h**: `BackupStatus` persists `localStorage.ozen.backup.lastAt`, checks on mount and hourly thereafter, fires silently when stale.

Setup: nothing per-machine. As long as an admin signs in with Google, the OAuth token grants drive.file access and they can patch the shared file. If the token is missing (older session, revoked consent), the button shows `שגיאה בייצוא` with a tooltip asking the admin to sign out and back in.

Since Supabase is the source of truth, this is for human-readable reporting/snapshots — not a sync mechanism.

Rust implementation: `src-tauri/src/drive_backup.rs`. Frontend: `src/services/backup.ts` + `src/components/BackupStatus.tsx` + `src/features/auth/useIsAdmin.ts`.

## Deferred / out of scope (don't build unless asked)
- Guest lists / ticketing
- Inventory
- Analytics / reports
- True offline mode (requires PowerSync/ElectricSQL or a custom sync engine)
- Tests, CI, signing

## UI conventions

### Filter search inputs (compact, one size)
All free-text search inputs in `.filter-bar` use a single compact size — `className="filter-search"` (`flex: 0 1 120px; min-width: 100px;` in `src/styles/global.css`). No variants; don't introduce a separate "sm" size. This applies to every table filter across Events, Payments, and Producers, including the name search and the producer search. If a future page introduces a long list with a text filter, reuse the same class.

### Producer filter
Whenever a list needs a "filter by producer" control, it is a **free-text search**, not a dropdown — the club will eventually have many producers, so dropdowns don't scale.

- Filter state holds a string (`producer: string`), not a producer id.
- Match is a case-insensitive substring check against `producer_name` (or the producer row's `name`).
- The input uses `className="filter-search"` (same size as every other search — see the convention above).
- Placeholder: `חיפוש לפי מפיק` (or `חיפוש לפי שם` if the page is the producers list itself, matching on `producers.name`).

Existing references: `src/features/events/EventsPage.tsx`, `src/features/payments/PaymentsPage.tsx`, `src/features/producers/ProducersPage.tsx`.

### Date-range filters
Whenever a list has a date-range filter, the two `<input type="date">` fields are preceded by tiny Hebrew labels — `מ` before "from" and `עד` before "to" — rendered as `<span className="filter-date-label">` (muted, 13px).

Pages that are conceptually organized by month (events, payments) use a **month-cursor pattern** at the top of the table card — a `.calendar-header` with prev `‹` / "היום" / next `›` buttons on one side and the month name (`MONTH_FMT.format(monthCursor)` from `src/features/events/monthNav.ts`) on the other. The month cursor drives the default filter; when the user sets an explicit from/to date, the month filter stops applying and a "(סינון תאריכים פעיל)" tag appears next to the month name. `"נקה סינון"` resets filters to empty (not to current month — the cursor handles that by default). Existing references: `src/features/events/EventsPage.tsx`, `src/features/payments/PaymentsPage.tsx`.

## Working style preferences
- Keep components small; repos flat (no ORM layer).
- Don't over-abstract — three similar forms is fine, no form factory.
- Stay Hebrew-first. Don't introduce i18n unless explicitly requested.
- All new UI must be checked for RTL correctness (alignment, icon sides, bidi on user values).
