# Calory — Assumptions & Plan (for review)

Status: scaffold complete (`npm run build` and `npm run lint` clean; `npm run dev` serves the shell). No feature code written. **Awaiting approval before Phase 1.**

## 1. Dependencies installed (exact) and why

| Package | Version | Why |
| --- | --- | --- |
| react / react-dom | 19.3.1 | Vite template default; required by stack |
| vite | 8.3.8 | Template default; builds fine on Node 20.20.2 |
| @vitejs/plugin-react | 6.3.0 | React transform |
| typescript | 7.0.2 | Template default (`tsc -b` passes) |
| tailwindcss + @tailwindcss/vite | 4.3.5 | Tailwind v4 via Vite plugin; tokens live in `@theme` in `src/index.css` (no `tailwind.config.js`) |
| react-router-dom | 7.18.7 | Routing, used in library (declarative) mode |
| zustand | 5.1.0 | Client/UI state |
| @tanstack/react-query | 5.108.4 | Server state |
| @supabase/supabase-js | 2.109.0 | Backend SDK |
| @tanstack/react-virtual | 3.14.28 | History virtualization (see ambiguity A2) |
| qrcode.react | 4.2.0 | Desktop install-gate QR |
| workbox-window | 7.4.1 | SW registration helper (Workbox) |
| vite-plugin-pwa (dev) | 2.0.0 | Generates manifest + Workbox SW (`generateSW`); **not in docs** — see §7 |
| oxlint (dev) | 1.95.0 | Template default linter |

## 2. Naming conventions

- Screens: `src/screens/PascalCase.tsx`, one named export per file (`export function Photo()`).
- Components: `src/components/PascalCase.tsx` (group by feature subfolder once >5 files).
- Hooks: `src/hooks/useThing.ts`. Types: `src/types/thing.ts` (PascalCase type names). Lib: `src/lib/camelCase.ts`.
- Named exports only; no default exports. Query keys defined in `src/lib/queryKeys.ts`.

## 3. State

**Zustand** (`src/stores/`): `scanStore` (captured Blob, thumbnail URL, AI result draft, edits, abort controller), `uiStore` (onboarding-complete flag, units kcal/kJ, disclaimer-ack, online status), `filtersStore` (search text, date range, kcal range, source).
**TanStack Query keys:** `['session']`, `['settings']`, `['meals', { q, range, kcal, source }]` (infinite), `['meal', id]`, `['scan-quota']` (if exposed). Mutations: `saveMeal`, `updateMeal`, `deleteMeal`, `uploadPhoto`, `scan`. Mutations invalidate `['meals']` / `['meal', id]`.

## 4. Routing

| Path | Screen | Kind |
| --- | --- | --- |
| (no route) | InstallGate | Wraps router via `<InstalledOnly>`; full-screen takeover |
| `/onboarding` | Onboarding | Full screen, first launch only |
| `/` | → redirect `/photo` | |
| `/photo`, `/history`, `/settings` | Photo / History / Settings | Tab bar |
| `/analyzing` | Analyzing | Modal push |
| `/result` | Result | Modal push |
| `/history/:id` | Detail | Modal push |
| `/history/:id/edit` | Result screen in edit mode | Modal push (see A8) |

## 5. Build order and checkpoints

**Phase 0 (finish):** (a) router + tab shell + `InstalledOnly` with dev bypass → `src/App.tsx`, `src/components/TabBar.tsx`; (b) migrations: `meals`, `user_settings`, indexes, `pg_trgm`, RLS, storage bucket + policies → `supabase/migrations/*.sql`; (c) RLS migration test (user A cannot read B) → `supabase/tests/`; (d) Supabase project + env wiring, anon-auth smoke check in `src/lib/supabase.ts`; (e) deploy pipeline. *Exit: installs as PWA, connects to Supabase.*
**Phase 1:** `src/lib/platform.ts` + `InstallGate` variants → `src/lib/auth.ts` (anon sign-in) → `src/lib/image/preprocess.ts` (crop, 1024px, JPEG .85, EXIF stripped by canvas re-encode) → `Photo` (+ file-input fallback) → `supabase/functions/scan/index.ts` (JWT user, 2 MB cap, 50/day, Gemini JSON mode) → `src/lib/scanSchema.ts` (client validation + sanity clamp) → `Analyzing` (cancel) → `Result` → save (meal row first, photo second) → basic `History` (newest first, virtualized). *Exit: photo → saved meal.*
**Phase 2:** pg_trgm search + filters → Edit/Delete → Settings (account convert, units, export/import, wipe) → Onboarding cards + disclaimer → empty/error/offline states → `prune-photos` + schedule → confidence chip + macros row polish. *Exit: shippable.*

## 6. Ambiguities / conflicts (not silently resolved)

- **A1.** Brief says `designs/`; repo folder is `design/`. Left as-is.
- **A2.** `@tanstack/virtual` does not exist on npm; installed `@tanstack/react-virtual`.
- **A3.** `Calory/` lives inside a larger git repo (`Intro to Python`, branch `uvu-build`) with many unrelated pending changes. Commits are path-scoped to `Calory/`. Should Calory get its own repo? The CI file only runs if `Calory/` is the repo root.
- **A4.** Install gate also shows in a normal browser tab after install (flow 7) — makes laptop development impossible without a bypass (proposed in §7).
- **A5.** QR points to `calory.app`; domain ownership unconfirmed. Using `VITE_APP_URL`.
- **A6.** `backend.md` says the client sends a "user id" to `scan`; this should come from the verified JWT, not the request body. I'll use the JWT.
- **A7.** Schema gaps: the 50/day cap needs a counter (table or count over a `scans` log) not defined; `user_settings` columns are only "units, photo_retention_days"; storage policies are "same shape" but unwritten. I'll propose concrete SQL before writing migrations.
- **A8.** No Edit screen is specced. Assuming Edit reuses the Result layout with Save → `update`.
- **A9.** `photo_retention_days` setting vs hard-coded 7-day prune: does the setting override? Assuming prune honors per-user value (default 7).
- **A10.** Macros row is hidden if any value is null, yet "each field editable" — a user can't add macros to a null set. Assuming an "Add macros" affordance is out of scope; they stay hidden.
- **A11.** Onboarding: spec says 3 cards, mockup shows one; no mockups for error, empty, offline, or delete-confirm states. I'll build them in the design language and flag for review.
- **A12.** "No analytics" (v1 out-of-scope) vs "opt-in Sentry" in the stack table. Assuming Sentry is deferred until Phase 3.
- **A13.** Hosting "Cloudflare Pages or Vercel" undecided; Phase 0 exit assumes Cloudflare Pages per phases section.
- **A14.** Export "hard-cap 1,000 meals" (architecture) vs "Export all data" (frontend). Using the cap, with a visible notice.
- **A15.** Camera permission: flow 2 asks during onboarding, but `getUserMedia` prompts at first use. Assuming the prompt fires on first entry to Photo.
- **A16.** Placeholder PWA icons are solid pink squares (no brand asset provided), and are declared `maskable` only; real icons needed before release.

## 7. Additions not in the docs

- `vite-plugin-pwa` — the practical way to get Workbox + manifest in a Vite build.
- `@tailwindcss/vite` — required by Tailwind v4.
- `src/hooks/`, `src/types/`, `src/stores/` folders (not in the layout diagram).
- **Dev-only install-gate bypass** (e.g. `?dev=1` honored only when `import.meta.env.DEV`).
- **Proposed, not installed:** Zod (AI-response validation; hand-written validator is the alternative) and Vitest (RLS/migration + schema tests).
- `Calory/.gitignore` additions for `.env*` and `supabase/.temp`.
