# Platform layer

Everything that differs between the Tauri desktop app and the website lives here.
Shared code imports from `@platform/*`; the build picks one folder:

| Command | `@platform/*` resolves to | Output |
|---|---|---|
| `npm run build` / `npm run dev` (also what Tauri runs) | `desktop/` | `dist/` |
| `npm run build:web` / `npm run dev:web` | `web/` | `dist-web/` |

Rules:
- `@tauri-apps/*` may be imported only from `desktop/` and from `src/features/updates/`
  (which only `desktop/components.ts` loads), so the website never bundles Tauri.
- Both folders must export the same names. `npm run build` type-checks shared code
  against `desktop/`, `npm run build:web` against `web/` (`tsconfig.web.json`).
