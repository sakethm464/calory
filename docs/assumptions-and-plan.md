> **Note:** the backend is now Neon, not Supabase. Signing in is required (no guest accounts) and photos are not auto-deleted. Where this document differs, [backend.md](backend.md) is current.

# Calory — Assumptions & Plan (for review)

**Status:** Phases 0–2 are implemented (code complete, not yet verified end to end). See **§9 Build status** at the bottom for what was verified, what wasn't, and every deviation from the design/docs. Sections 0–8 below are the original review doc; where §9 contradicts them, §9 wins.

Repo root is this folder (`git init`, branch `main`).

---

## 0. Review of the previous session's doc

The previous `assumptions-and-plan.md` listed 16 items (A1–A16), not 3 — if you saw only 3 somewhere (a chat summary, perhaps), that's not what was on disk. It also said "scaffold complete" with installed versions, but this folder had no `package.json` or `src/` — it described the abandoned location. All versions below are re-resolved from a fresh install.

| Old | Topic | Verdict |
| --- | --- | --- |
| A1 | `designs/` vs `design/` | **Resolved** — `design/` |
| A2 | `@tanstack/virtual` doesn't exist | **Resolved** — `@tanstack/react-virtual` |
| A3 | Calory nested in another git repo | **Resolved** — this folder is the repo root |
| A4 | Install gate blocks laptop dev | **Resolved** — `VITE_SKIP_INSTALL_GATE=true` in `.env.local`. I'd revise the old `?dev=1` idea: env var only, and ignored in production builds |
| A5 | QR domain `calory.app` unconfirmed | **Agree, still open** (Q31) |
| A6 | User id from JWT, not body | **Resolved** — `supabase.auth.getUser()` in `scan` |
| A7 | Schema gaps (cap counter, settings cols, storage policies) | **Part resolved** — `scan_counters` approved. **Still open:** `user_settings` columns, storage policy SQL, `updated_at` trigger (Q9–Q11) |
| A8 | No Edit screen specced | **Resolved** — inline editing on Detail. Drops the `/history/:id/edit` route. New sub-questions in Q34 |
| A9 | Retention setting vs hard-coded 7 days | **Agree, still open** (Q21, Q23) |
| A10 | Macros hidden if any null, yet "editable" | **Resolved, and reversed** — always rendered, "N/A" placeholder, tap to edit. This contradicts `frontend.md` (see §8). New sub-questions in Q35 |
| A11 | Onboarding 3 cards vs 1 mockup; missing state designs | **Agree, still open** — and the gap is bigger than I listed then (Q27) |
| A12 | "No analytics" vs "opt-in Sentry" | **Agree, still open** — I'd defer Sentry to Phase 3 (Q51) |
| A13 | Cloudflare Pages vs Vercel | **Agree, still open** (Q50) |
| A14 | Export cap 1,000 vs "all data" | **Agree, still open** (Q26) |
| A15 | Camera permission timing | **Agree, still open** (Q20) |
| A16 | Placeholder icons | **Revise** — real icons needed, but also see Q32 (maskable-only icons are a bug, not just a placeholder) |

---

## 1. What I installed, and why

Node 20.20.2 / npm 10.8.2. Versions are exactly what resolved on 2026-11-25 (`package.json` uses `^` ranges; `package-lock.json` pins).

**Runtime**

| Package | Version | Why |
| --- | --- | --- |
| react, react-dom | 19.3.1 | Stack (`create-vite` default) |
| react-router-dom | 7.18.7 | Routing; used in declarative (`<BrowserRouter>`) mode, not framework mode |
| zustand | 5.1.0 | Client/UI state |
| @tanstack/react-query | 5.108.4 | Server state, caching, mutations |
| @supabase/supabase-js | 2.109.0 | Backend SDK |
| @tanstack/react-virtual | 3.14.28 | History virtualization (name corrected from docs) |
| qrcode.react | 4.2.0 | Desktop install-gate QR |
| zod | 4.6.7 | AI response + import file validation (approved) |
| workbox-window | 7.4.1 | Workbox runtime; imported by vite-plugin-pwa's `virtual:pwa-register` (bundled as its own chunk in the build) |

**Dev**

| Package | Version | Why |
| --- | --- | --- |
| vite | 8.3.8 | Build tool (`create-vite` default) |
| @vitejs/plugin-react | 6.3.0 | React transform |
| typescript | 7.0.2 | `create-vite` default; `tsc -b` passes |
| tailwindcss, @tailwindcss/vite | 4.3.5 | Tailwind v4 via Vite plugin (approved); no `tailwind.config.js`, tokens in `@theme` |
| vite-plugin-pwa | 2.0.0 | Manifest + Workbox `generateSW` (approved) |
| vitest | 4.1.12 | Tests (approved) |
| oxlint | 1.95.0 | `create-vite` default linter — **not on your approved list; flagging**. Easy to swap for ESLint if you prefer |
| @types/node, @types/react, @types/react-dom | 24.19.4 / 19.3.3 / 19.3.0 | Types |

**Known audit noise:** `npm audit` reports 4 moderate findings (`glob`/`minimatch` via `workbox-build` via `vite-plugin-pwa`). Build-time only, nothing ships to the client. The suggested fix (`--force`) downgrades vite-plugin-pwa to 1.1.0; I did not apply it.

I did **not** add a form library, date library, icon library, or test-utils (RTL/jsdom). Vitest runs in the `node` environment for now.

---

## 2. Folder & naming conventions

```
src/
  main.tsx            entry; registers the service worker
  App.tsx             (shell only for now)
  index.css           Tailwind import + @theme design tokens
  screens/            one file per screen: InstallGate, Onboarding, Photo, Analyzing, Result, History, Detail, Settings
  components/         shared UI (TabBar, MacrosRow, ConfidenceStars, …)
  lib/                supabase.ts + non-UI logic (camelCase files)
supabase/
  migrations/         timestamped SQL (placeholder only so far)
  functions/scan/, functions/prune-photos/   Deno edge functions (501 stubs)
public/               manifest icons, favicon
.github/workflows/ci.yml
```

- Screens/components: `PascalCase.tsx`, **named exports only** (`export function Photo()`), no default exports.
- Lib/hooks: `camelCase.ts` (`src/lib/scanSchema.ts`, `src/hooks/useMeals.ts`).
- Added **on first use** (not pre-created, since git doesn't track empty dirs): `src/stores/`, `src/hooks/`, `src/types/`, `supabase/tests/`, `supabase/functions/_shared/`.
- Tests colocated: `src/**/*.test.ts`; DB/RLS tests in `supabase/tests/`.
- Query keys centralised in `src/lib/queryKeys.ts`.
- Tailwind tokens (from the design `:root`): `bg-bg`, `bg-surface`, `text-text-dim`, `text-text-mute`, `text-pink`, `text-warm`, `border-border`, `rounded-card` (22px), `rounded-field` (14px), `shadow-card`, `font-headline`, `font-body`, plus `bg-pink-grad`, `bg-calorie-grad`, `text-calorie-grad`. Headline stack: `ui-rounded, "SF Pro Rounded", "SF Pro Display", -apple-system, …`. SF Pro is only present on Apple devices; elsewhere it falls through to the system font (see Q29).
- Commits: small, scoped, imperative subject; docs/design never edited except this file.

---

## 3. State

**Zustand** (`src/stores/`)

| Store | Holds | Persisted |
| --- | --- | --- |
| `scanStore` | captured `Blob`, thumbnail object-URL, AI result draft, `AbortController` | No (memory only — see Q17) |
| `uiStore` | onboarding-complete, disclaimer-acknowledged, online status | localStorage (the two flags) |
| `filtersStore` | search text, date range (`all/today/week/month`), kcal range, source | No |

Edits on the Detail screen use local component state, committed through the `updateMeal` mutation. No form library.

**TanStack Query keys** (`src/lib/queryKeys.ts`)

| Key | Data |
| --- | --- |
| `['session']` | current auth session / anonymous user |
| `['settings']` | `user_settings` row |
| `['meals', { q, range, kcalMax, source }]` | infinite list (keyset on `created_at`) |
| `['meal', id]` | one meal |
| `['photo-url', path]` | signed URL for a private photo |
| `['scan-usage', 'YYYY-MM-DD']` | today's `scan_counters.count`, for "X of 50 scans used today" |

Mutations: `scan`, `saveMeal`, `uploadPhoto`, `updateMeal`, `deleteMeal`, `updateSettings`, `exportData`, `importData`, `wipeData`. `saveMeal/updateMeal/deleteMeal/importData/wipeData` invalidate `['meals']` and `['meal', id]`; `scan` invalidates `['scan-usage']`.

---

## 4. Routing

| Path | Screen | Kind |
| --- | --- | --- |
| *(no route)* | InstallGate | `<InstalledOnly>` wraps the router; bypassed when `import.meta.env.DEV && VITE_SKIP_INSTALL_GATE === 'true'` |
| `/onboarding` | Onboarding | Full screen; redirect here until `uiStore.onboardingComplete` |
| `/` | → `/photo` | |
| `/photo`, `/history`, `/settings` | Photo / History / Settings | Tab bar |
| `/analyzing` | Analyzing | Modal push |
| `/result` | Result (new scan) | Modal push |
| `/history/:id` | Detail (inline edit) | Modal push |

`/history/:id/edit` from the old plan is **dropped** (inline edit). Guards: `/analyzing` and `/result` redirect to `/photo` if `scanStore` has no blob/draft (refresh safety).

---

## 5. Build order & file-level checkpoints

Each phase starts with a short "assumptions" note in chat before code. **Phase 1 does not start until you approve this doc.**

**Phase 0 — remaining (shell → connected)**
1. `src/App.tsx`, `src/components/TabBar.tsx`, `src/components/InstalledOnly.tsx`, QueryClient provider, router → blank tab shell; gate bypass works.
2. `supabase/migrations/*.sql` — `meals`, `user_settings`, `scan_counters`, `pg_trgm`, indexes, `updated_at` trigger, RLS, `meal-photos` bucket + storage policies. **SQL posted for your review before it's written** (Q9–Q12).
3. `supabase/tests/rls.test.ts` — user A cannot read/write B's meals, photos, counters (CI-blocking).
4. `src/lib/supabase.ts` (real env wiring) + anonymous-auth smoke check.
5. Deploy pipeline (host per Q50) + CI extended with the RLS test.
*Exit: blank app installs as a PWA, connects to Supabase.*

**Phase 1 — MVP**
1. `src/lib/platform.ts` + `screens/InstallGate.tsx` (variants) + `qrcode.react` QR
2. `src/lib/auth.ts` (anonymous sign-in on first launch)
3. `src/lib/image/preprocess.ts` (+ tests) — crop, 1024px long edge, JPEG q0.85, EXIF stripped by canvas re-encode
4. `screens/Photo.tsx` (+ file-input fallback)
5. `supabase/functions/_shared/scanSchema.ts` (Zod) and `supabase/functions/scan/index.ts` — JWT user, 2 MB cap, `scan_counters` increment, Gemini JSON mode, error codes
6. `src/lib/scanSchema.ts` client validation + sanity checks (+ tests)
7. `screens/Analyzing.tsx` (cancel), `screens/Result.tsx` (always-on macros row, N/A, tap-to-edit)
8. Save path: meal row first, photo second
9. Basic `screens/History.tsx` (newest first, virtualized, grouped by day)
*Exit: photo → saved meal.*

**Phase 2 — v1**
1. Search (pg_trgm) + filters
2. `screens/Detail.tsx` inline edit + delete (+ photo-expired state)
3. `screens/Settings.tsx` — account convert/sign in/out, units, retention, scans-used line, export/import, wipe, re-run onboarding
4. `screens/Onboarding.tsx` (3 cards) + first-run disclaimer
5. Empty / error / offline states
6. `supabase/functions/prune-photos` + schedule
7. Confidence chip + macros polish
*Exit: shippable.*

---

## 6. Remaining ambiguities (all of them)

Status: **Open** = needs your call; **Proposed** = I have a default and will use it unless you object. Nothing below is silently resolved.

### Data model & backend
- **Q9. `user_settings` columns.** Docs: "units, photo_retention_days". Proposed: `user_id pk, units text check in ('kcal','kj') default 'kcal', photo_retention_days int default 7, created_at, updated_at`. *(Proposed)*
- **Q10. Storage policies.** "Same shape" is unwritten. Proposed: bucket `meal-photos` private; object path `{user_id}/{meal_id}.jpg`; policies key on `(storage.foldername(name))[1] = auth.uid()::text`. **Note this changes the docs' "keyed by meal uuid"** (needed so RLS can match owner). *(Proposed — conflicts with docs)*
- **Q11. `updated_at`.** No trigger is specced; the column won't update itself. Proposed: `moddatetime` trigger. Also `check` constraints on `source in ('photo','manual')`, `calories >= 0`. *(Proposed)*
- **Q12. `scan_counters` design.** Table `(user_id, date, count, primary key (user_id, date))`. Open sub-questions: (a) **which day** — UTC or user-local? Proposed UTC, displayed as "today (UTC)"; (b) count **before** or **after** Gemini returns — proposed before (prevents spam), with no refund on failure; (c) atomic increment via a SQL function/`upsert … count = count + 1` run with the service role inside `scan`; users get `select`-only RLS; (d) the cap `50` as an env var rather than a literal; (e) **a wipe must not reset counters**, or wipe becomes a cap bypass. *(Open: a, b)*
- **Q13. Anonymous-account farming bypasses the 50/day cap.** Anyone can mint unlimited anonymous users. The cap is per-user, the Gemini quota is global (1,500/day). Anonymous sign-ins must be **enabled** in the Supabase dashboard (off by default). Options: Supabase captcha/IP rate limits, or an additional global/IP cap in `scan`. *(Open — likely accept for v1 and watch)*
- **Q14. Two different 429s.** Per-user cap vs Gemini global quota need distinct error codes so the UI can say "you've used your 50" vs "AI quota exceeded, try tomorrow". Docs use 429 for both. *(Proposed: `{error: 'user_cap' | 'ai_quota'}`)*
- **Q15. Gemini specifics.** "Gemini Flash" has no model id; free-tier limits quoted (1,500/day, 15/min) should be re-verified before launch. Also: **free-tier content may be used by Google to improve products** (verify current terms) — in tension with "photos not highly sensitive" and the "no tracking" copy on the gate. `meals.model` stores the id. *(Open — needs a decision on model id and acceptance of the data-use terms)*
- **Q16. Photo deletion on meal delete.** Docs say "deleting a meal row triggers deletion of its photo". A DB trigger deleting from `storage.objects` via SQL removes the row but historically not the underlying file. Proposed: client calls `storage.remove` in `deleteMeal` (and wipe), with `prune-photos` also sweeping orphans nightly. *(Proposed)*
- **Q17. Photo blob lives only in memory** until Save (frontend.md), but failure modes #3 and #4 need a **retry upload** on Detail and "scan state preserved locally" after session expiry. Neither works if the blob is gone. Options: persist the pending blob in IndexedDB (small, no new lib via native API) or drop those affordances for v1. *(Open — real contradiction)*
- **Q18. Shared schema between client and Deno.** Zod schema is needed in both. Options: duplicate (simple, can drift) or one file in `supabase/functions/_shared/` imported by the client via relative path (needs tsconfig/Vite include and Deno `npm:` specifier). *(Proposed: shared file, verify it deploys)*
- **Q19. 2 MB cap** — on the base64 string or decoded bytes? (+33% inflation.) Preprocessed images are ~150–250 KB so it's moot in practice. *(Proposed: decoded bytes)*
- **Q20. Camera permission timing.** Flow 2 says camera permission comes in onboarding; `getUserMedia` can only prompt at first use. Proposed: prompt on first entry to Photo, with an explainer if denied (failure #9 → file picker). *(Proposed)*
- **Q21. Prune scheduling.** "Scheduled function" needs `pg_cron` + `pg_net` (or Supabase's scheduler) and the service-role key; unspecified. Also does prune use the per-user `photo_retention_days` or a flat 7? *(Proposed: per-user value)*
- **Q22. Sanity clamp for AI values** (failure #2 says "clamps or flags", no numbers). Proposed: round calories to int; **reject** negatives/NaN; **flag** (yellow banner, user must confirm) when calories > 3,000 or any macro > 300 g or macro kcal (4P+4C+9F) differs from calories by > 50%. *(Open — please pick thresholds)*
- **Q23. Retention options.** Design shows "7 days ›" with a chevron — what are the choices (1/3/7/30/never)? Storage free tier is 1 GB; at ~200 KB/photo that's ~5,000 photos. *(Open)*
- **Q24. Import semantics.** "Merge upserts by `id`" — if the file's meal id exists under a **different user**, upsert hits an RLS violation and fails the batch. Proposed: on import, force `user_id = current user` and regenerate ids that collide; validate with Zod; photos > 2 MB rejected. *(Proposed)*
- **Q25. Wipe scope.** Meals + photos + settings; **not** the auth user and not `scan_counters`. Is "delete account" in scope? Docs don't list it. *(Proposed: not in v1)*
- **Q26. Export cap.** Architecture: hard-cap last 1,000 meals; frontend: "Export all data". Proposed: cap with a visible notice. Also failure #15 ("delete the partial file") can't be done after a browser download starts — proposed: build the JSON in memory, trigger the download only on completion, abort cleanly if sign-out happens first. *(Proposed)*

### Frontend / design
- **Q27. Screens with no design.** Missing from the mockups: error states, empty states (history, search), offline banner, delete confirmation, wipe two-step confirm, sign-in/sign-up form, password reset, import merge/replace prompt, first-run disclaimer, onboarding cards 2 & 3 (only card 1 shown), installed-PWA hint ("Open in Calory"), iOS-Chrome and in-app-browser gate variants, photo-expired state on Detail. I'll build them in the design language and flag each for review. *(Proposed)*
- **Q28. Install gate: tabs vs detection.** The design shows user-switchable iOS/Android/Desktop tabs; `frontend.md` picks the variant by UA. Proposed: UA picks the default tab, user can switch. The Desktop tab has no copy in either source. *(Open)*
- **Q29. Design scale.** Mockups are 320 px-wide frames ("390 pt scaled"), with fake status bars, notches, and the 9:41 clock. Proposed: don't render any fake device chrome; use `env(safe-area-inset-*)`; use the design's px values as-is. Real iPhones are ~390 px wide, so type will read slightly small — confirm, or I scale ~1.15×. *(Open)*
- **Q30. Tab label.** Design says "Capture"; docs/routes say "Photo". Proposed: label "Capture", route `/photo`. *(Proposed)*
- **Q31. QR target.** `calory.app` is unconfirmed. Proposed `VITE_APP_URL`, default `https://calory.app`. *(Open — do you own it?)*
- **Q32. Icons.** Placeholders are generated pink-gradient squares. They're declared `purpose: maskable` **only**; browsers need an `any` icon too, and maskable art needs a safe zone. iOS uses `apple-touch-icon.png` (180). Need a real mark before release. *(Open)*
- **Q33. Macros row layout.** Design shows a 3-tile grid (Detail only); `frontend.md` describes a text strip (`28g protein · 85g carbs · 22g fat`); the design's **Result** screen has no macros row at all. Proposed: the 3-tile grid on both Result and Detail, "N/A" in muted text for nulls. *(Proposed — raising a design discrepancy)*
- **Q34. Inline edit mechanics.** The design's Detail has **Edit** and **Delete** buttons and a "⋯" button, neither specified. With inline editing: does **Edit** toggle an edit mode (inputs + Save/Cancel), while macro tiles are also tap-to-edit regardless? "⋯" has no defined actions. Proposed: tap-to-edit on every field with auto-save on blur → **Edit** button becomes redundant. Or keep Edit as an explicit mode and apply tap-to-edit only there. *(Open)*
- **Q35. Macros data shape.** Store `macros` as an object with three nullable keys (`{protein_g, carbs_g, fat_g}`), never SQL NULL, so partial fills work. Manual-source meals start all-N/A. Validation: non-negative numbers, ≤ 1 decimal. *(Proposed)*
- **Q36. Ingredient editing.** Result shows chips (+ "+ Add"), Detail shows rows with per-ingredient kcal; no edit UI is designed for name/grams/kcal. Do ingredient edits recalculate the total? Proposed: no — total is independent. *(Open)*
- **Q37. Confidence text.** Design shows 4 stars labeled "High confidence"; docs map stars from thresholds but not text. Proposed: 5–4 → "High", 3 → "Medium", 2–1 → "Low"; hide the chip for manual meals (null confidence). *(Proposed)*
- **Q38. Camera chrome.** Design shows four controls with no spec: top-left (sun/rays icon), top-right (upload-arrow icon), bottom-left (gallery), bottom-right (grid). Proposed: top-left = torch (if supported, else hidden), top-right/bottom-left = gallery picker, bottom-right = hidden until defined. Frame guide: design 240 px fixed vs docs "80% of viewport width". *(Open)*
- **Q39. History filters.** Design has chips All / Today / This week / This month / "< 500 kcal"; `frontend.md` adds a calorie **range slider** and a **source** filter. Proposed: chips as designed plus a "Filters" sheet for slider and source. *(Open)*
- **Q40. Search with trigram.** `pg_trgm` needs ≥ 3 chars to use the index, but success criterion is "1–2 keystrokes". Proposed: `ilike '%q%'` (works for any length; index helps at ≥ 3; table is ≤ ~1,000 rows/user). Needs the extension created in a migration. *(Proposed)*
- **Q41. Date boundaries.** "Today / this week / this month" and day grouping use the device timezone; the server stores UTC. The client must send boundary timestamps. Week starts Monday or Sunday? *(Proposed: device locale; Monday)*
- **Q42. Sticky day headers + virtualization.** `@tanstack/react-virtual` doesn't do sticky out of the box; I'll flatten headers into the virtual list and make the active header sticky manually. *(Proposed)*
- **Q43. Units (kJ).** Display-only ×4.184; stored values stay kcal. Source of truth: `user_settings.units` with a local cache. *(Proposed)*
- **Q44. First-run disclaimer.** Required by backend.md, not designed. Proposed: a dismissible sheet after onboarding, flag in `uiStore`; the Settings footer line already exists in the design. *(Proposed)*
- **Q45. Install-gate edge cases.** Desktop Chrome installed-PWA reports `standalone`, so desktop users who install pass the gate (contradicts "desktop visitors always see the gate"). Also the "never installed on Android and event never fires" fallback path. *(Open — acceptable?)*

### Auth & accounts
- **Q46. "I already have an account"** (onboarding) while holding an anonymous session: signing in to an existing account **can't merge** the anonymous data. Options: warn and discard; or offer export → import. Design doesn't say. *(Open)*
- **Q47. Anonymous → email conversion.** `auth.updateUser({ email, password })`: Supabase's default email-confirmation setting keeps the user anonymous-ish until confirmed. Need to decide: require confirmation (redirect URL, email template) or disable it. Also password reset isn't specced. *(Open)*
- **Q48. Sign out.** Warns anonymous users that data is lost; after sign-out, do we create a fresh anonymous user automatically? *(Proposed: yes)*
- **Q49. Onboarding flag location.** "Re-run onboarding resets flag" — local (lost on clear) vs `user_settings`. Proposed: local `uiStore`. *(Proposed)*

### Tooling & process
- **Q50. Hosting.** Cloudflare Pages or Vercel; Phase 0 exit assumes Cloudflare Pages. Both need SPA fallback (`/index.html`). *(Open)*
- **Q51. Sentry vs "no analytics".** Proposed: defer to Phase 3. *(Open)*
- **Q52. RLS tests in CI.** Need a local Supabase stack (Docker) in GitHub Actions. Proposed: Vitest + supabase-js against `supabase start`, not pgTAP. *(Proposed)*
- **Q53. Edge-function CORS, `verify_jwt`, timeouts.** Not in docs. Proposed: `verify_jwt = true`, CORS allow the app origin, Gemini call timeout ~20 s (a scan must land under 10 s in the success criterion — Gemini latency is the main risk). *(Proposed)*
- **Q54. Empty `CLAUDE.md`.** There's a zero-byte `CLAUDE.md` at the repo root. Want me to populate it (commands, conventions, ground rules) after review? *(Open)*
- **Q55. Line endings.** Git warns LF→CRLF on Windows. Proposed small `.gitattributes` (`* text=auto eol=lf`). *(Proposed)*

---

## 7. Added beyond the docs, and why

| Addition | Why |
| --- | --- |
| `vite-plugin-pwa`, `@tailwindcss/vite`, `zod`, `vitest` | Approved by you |
| `oxlint` | Ships with `create-vite`; flagged, not on your list |
| `scan_counters` table + "X of 50 scans used today" in Settings | Approved: the 50/day cap needs storage (not in docs) |
| `VITE_SKIP_INSTALL_GATE` | Approved dev bypass (DEV builds only) |
| `src/stores/`, `src/hooks/`, `src/types/`, `supabase/tests/`, `supabase/functions/_shared/` | Created on first use; not in the docs' layout diagram |
| `.env.example`, README stub, CI stub | Requested in Step 1 |
| `src/vite-env.d.ts` typed env | Type-safe `import.meta.env` |
| Workbox `NetworkOnly` rule for `*.supabase.co` | Implements "Supabase API calls: network-only" |
| `navigateFallback: /index.html` | SPA deep links open offline |
| Generated placeholder PNG icons (192/512/180) + SVG favicon | Manifest needs icons to install; no brand asset exists |
| `apple-mobile-web-app-*` meta tags, `viewport-fit=cover`, `theme-color` | iOS standalone behaviour and safe areas |
| Per-user storage path `{user_id}/{meal_id}.jpg` (proposed, Q10) | Needed for storage RLS |
| `['photo-url', path]` and `['scan-usage', date]` query keys | Private bucket needs signed URLs; usage line |

---

## 8. Docs that are now out of date (I did not edit them — rule)

- `frontend.md` — macros "hidden when any value is null"; flow 5 and the "Edit" button description (now inline editing); "7 in-app screens" list includes Edit-less Detail only.
- `architecture.md` / `backend.md` — `@tanstack/virtual` (→ `@tanstack/react-virtual`); `meals` + `user_settings` only (now + `scan_counters`); client "sends … user id" to `scan` (now JWT only); photo key "meal uuid + .jpg" (proposed `{user_id}/{meal_id}.jpg`).

---

## 9. Build status (after "finish the whole thing")

### Verified
- `tsc -b`, `oxlint` (1 warning: TanStack Virtual "incompatible-library" notice, harmless), `vite build`, and the dev server boot all pass.
- 45 unit tests pass: scan schema + sanity flags + confidence mapping, preprocess geometry, dates, units, parsing, import-file validation, platform/gate-variant detection.

### NOT verified — please treat as untested
- **Nothing has been run in a browser or on a phone.** Camera, install flow, layout fidelity vs the design, and the sticky-header virtual list were never seen rendering.
- **The SQL migration has never been executed.** The Docker daemon wasn't running, so I didn't start a local Supabase. The RLS test suite (`supabase/tests/rls.test.ts`, 9 tests) is written and is skipped unless `SUPABASE_URL` etc. are set. First thing to do: `supabase start`, then run it.
- **Edge functions have never run** (no Deno here). `scan` has not talked to Gemini; the model id `gemini-2.5-flash` and the `responseSchema` shape are from memory and need checking against current Gemini docs (Q15).
- No Supabase project exists, no deploy pipeline, no hosting (Q50). Phase 0 step 5 ("deploy pipeline") is **not done**.

### Decisions I made from the "Proposed" list (override any)
Q9 settings columns · Q10 `{user_id}/{meal_id}.jpg` storage path · Q11 `updated_at` trigger + check constraints · Q12 UTC day, count-before-call, no refund, atomic `increment_scan` (service role only), cap in `SCAN_DAILY_LIMIT` · Q14 `user_cap` vs `ai_quota` codes · Q16 client removes photo on delete · Q18 shared Zod file in `supabase/functions/_shared/` · Q19 2 MB on decoded bytes · Q20 camera prompt on first Photo entry · Q22 thresholds: flag > 3,000 kcal, any macro > 300 g, or macros-vs-calories off by > 50%; negatives rejected · Q23 retention options 1/3/7/30 days · Q24 import: validate all first, force current user id, regenerate colliding ids · Q25 wipe keeps account and scan counters · Q26 export capped at 1,000, download only on completion · Q30 "Capture" label · Q35 macros always an object of three nullable keys · Q37 High/Medium/Low text · Q40 `ilike '%q%'` search · Q41 Monday-start weeks, device timezone · Q43 kJ display-only · Q44 first-run disclaimer sheet · Q48 sign-out starts a fresh anonymous session · Q49 onboarding flag in localStorage · Q53 `verify_jwt`, 20 s Gemini timeout, `ALLOWED_ORIGIN` env · Q55 `.gitattributes`.

### Deviations from the design (raised, not hidden)
1. **Detail has no Edit button and no "⋯" button.** Every field is tap-to-edit and autosaves on blur (Q34, my proposal). Delete is full width. The design's Edit/⋯ are undefined with inline editing.
2. **Camera controls:** top-left = flash (only if the device supports torch, else blank); bottom-left = gallery; bottom-right = **manual entry** (pencil) instead of the design's grid icon; top-right (upload icon) omitted since the gallery is bottom-left (Q38).
3. **Result screen shows the macros tile row**, which the design's Result mockup lacks (your decision); I used the Detail tile style, not the text strip in `frontend.md`.
4. **Onboarding:** "Next" on cards 1–2, "Get started" on card 3 (design shows "Get started" on card 1). Cards 2 and 3 copy is mine.
5. **Install gate:** content/steps for the Android and Desktop tabs are my own copy (not in the design). The fake QR in the design is a real `qrcode.react` QR. The phone mockup on the right is shown only on wide screens.
6. **No fake device chrome** (status bar, notch); safe-area insets instead. Sizes use the design's px values as-is, so type reads slightly small on a ~390 px phone (Q29 still open).
7. Added UI the design doesn't have: filter panel (calorie slider + source) behind a "Filters" chip, scans-used line, retention picker, import merge/replace sheet, auth sheet, disclaimer sheet, offline banner, sanity-flag banner, "photo removed" and "retry upload" notes on Detail.
8. Scan animation: the design's static scan line sweeps up and down.

### Known gaps / things I'd do next
- **Q17 resolved (upload at capture):** the photo uploads to Storage right after capture (`{user_id}/{meal_id}.jpg`), in parallel with the scan. Save only references the path. The unsaved draft + path persist in localStorage, so a reload shows a Resume/Discard banner on Photo (auto-discarded after 48 h, or if the user changed). Discard/cancel/retake delete the uploaded file; abandoned uploads are swept nightly after 3 days (`orphan_photos`, migration `20260126…`). If the upload fails twice, the meal is saved without a photo and Detail offers "Retry upload" (in-memory blob only). **Untested against a real Supabase.**
- **Q13:** anonymous-user farming can bypass the 50/day cap; no captcha or IP limit.
- **Q47:** email confirmation is **off** in `config.toml` for v1 convenience — turn it on and add redirect/email templates before launch. Password reset is not built.
- **Q46:** signing into an existing account from a guest session discards guest data (warned in the UI).
- **Q15:** Gemini free-tier data-use terms still need your decision.
- **Q45, Q31, Q50, Q51:** domain, hosting, Sentry — unchanged and open. **Q32 (icons) done:** own "C"-plate mark generated by `scripts/generate-icons.mjs` (any + maskable + apple-touch + favicon).
- `prune-photos` has no schedule configured (SQL in README); the orphan-photo sweep is not implemented (only expired-photo cleanup); a batch full of not-yet-expired rows could starve the loop.
- Main JS bundle is ~710 kB (209 kB gzip); no code-splitting yet.
- `docs/` (frontend/backend/architecture) are still stale per §8; I didn't touch them.
- `CLAUDE.md` is still empty (Q54).

### Commits
docs/design baseline → scaffold → router/tab shell → schema + edge functions → client data layer → shared components → screens → RLS test/CI/README → this doc update.
