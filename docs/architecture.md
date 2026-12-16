> **Note:** the backend is now Neon, not Supabase. Signing in is required (no guest accounts) and photos are not auto-deleted. Where this document differs, [backend.md](backend.md) is current.

# Calory — Architecture

High-level shape of the system, the stack, and the build plan. Details live in `frontend.md` and `backend.md`.

## What Calory is

A mobile-first PWA that turns a phone photo of a meal into a calorie estimate, saved to a searchable history. One scan, one tap, one saved record.

### In scope for v1

- Photo capture from the phone camera, with a framing guide
- One Gemini Flash call per photo → calorie estimate, meal label, ingredient list, confidence, macros
- Per-meal macros display (protein / carbs / fat) on Result and Detail screens, when the AI returns them
- Supabase-backed persistence (meals in Postgres, photos in Storage, accounts via Auth)
- Anonymous-by-default users; convert to email + password without data loss
- History screen with search by meal label
- Manual edit of any field after a scan
- Export / import of all data as JSON
- Installable PWA with offline shell

### Out of scope for v1

- Barcode scanning, menu lookup, recipe parsing
- Macro aggregation dashboards (daily totals, weekly charts, macro goals)
- Allergen / toxin detection beyond what the AI opportunistically returns
- Reminders, streaks, notifications
- Analytics / telemetry
- Importing meal data from other apps

### Success criteria

- Photo → saved meal in under 10 seconds on a mid-range phone
- History search returns a known meal in 1–2 keystrokes
- $0 to run on free tiers at realistic v1 usage
- Zero data loss across refresh, install, browser restart

## System architecture

Three zones, one path for data:

```
YOUR PHONE  →  SUPABASE  →  GEMINI FLASH
(React PWA)    (backend)    (AI)
```

**Phone** runs the UI, camera, and all client-side preprocessing. It only talks to Supabase.

**Supabase** holds everything persistent:
- **Auth** — sign-in and per-row access control
- **Postgres** — the `meals` and `user_settings` tables, with row-level security
- **Storage** — private `meal-photos` bucket
- **Edge Functions** — `scan` (AI proxy, holds the Gemini key) and `prune-photos` (nightly cleanup)

**Gemini Flash** is the AI. It never sees the user — only the edge function talks to it, using an env-var API key.

Flow of one scan:
1. Phone takes photo, cleans it up (crop, downscale, strip GPS)
2. Phone calls Supabase edge function `scan` with the JPEG
3. Edge function calls Gemini with the photo + prompt
4. Gemini returns structured JSON (label, calories, confidence, ingredients, macros)
5. Edge function returns JSON to phone
6. User reviews, edits if needed, taps Save
7. Phone writes meal row to Postgres + uploads photo to Storage (both under the user id)

### Why Supabase and not build backend from scratch

Auth, Postgres, file storage, edge functions, each done well, is weeks of plumbing — signup flow, password reset, hosting, schema migrations, upload endpoints. Supabase bundles all of it as a managed service with a client library. Free tier covers 500 MB Postgres, 1 GB Storage, 50k monthly users.

### Why sign-in is optional

Forcing an account before the first scan kills install rates. Supabase anonymous users mean the app silently creates a throwaway user id on first launch so meals have a home; user can convert to a real account later without losing data.

## Assumptions

Things the design takes for granted. If any of these change, the architecture needs to be revisited.

- **Supabase remains the backend.** Swapping it later is a real lift — auth, DB, storage, and edge functions would all need replacements.
- **Gemini Flash free tier stays generous enough for early usage.** If Google tightens it, we either pay or swap models.
- **Users are on modern mobile browsers** that support PWAs, `display-mode: standalone`, and `getUserMedia`. Older browsers hit the install gate but can't actually install.
- **One user = one account.** No shared households, no multi-user meal logs.
- **Photos are not highly sensitive.** No at-rest encryption beyond what Supabase Storage already provides; RLS is the only access control.
- **Gemini's confidence scores are roughly meaningful.** Not calibrated, but useful enough to drive the 1–5 star chip.
- **An anonymous Supabase user id is stable across sessions in the same browser profile.** Clearing site data wipes the anonymous account's data — this is by design.
- **The AI's macro and calorie estimates are approximations.** Users understand this (content-safety disclaimer on first run) and the UI keeps every field editable.

## Failure modes

The cross-cutting failure classes the architecture is designed to handle. Per-function failure modes (null checks, overflow, type coercion) are a coding-time concern, not covered here.

| # | Failure | What the system does |
| --- | --- | --- |
| 1 | AI returns malformed JSON or outright fails | Client-side schema validation; on failure, show inline error with Retry + Enter manually |
| 2 | AI returns extreme values (e.g. 50,000 kcal, negative macros) | Client-side sanity check clamps or flags; user prompted to edit before Save |
| 3 | Network drops mid-scan (meal saved, photo upload fails) | Save meal row first, upload photo second; failed upload leaves meal with null `photo_path` + a "retry upload" affordance on the Detail screen |
| 4 | Session expires mid-scan | `supabase-js` auto-refreshes; if refresh fails, surface "Sign in again" with the scan state preserved locally |
| 5 | Supabase quota exceeded (storage, edge invocations) | Edge function returns 503; app shows "Service temporarily unavailable, try later" |
| 6 | Gemini daily rate limit hit (1500/day shared) | Edge function returns 429; app shows "AI quota exceeded, try again tomorrow or enter manually" |
| 7 | Anonymous → real account conversion fails mid-flight | Keep the anonymous session alive; surface the error, don't orphan the data |
| 8 | Photo prune job fails one night | Idempotent: next night's run catches it; a stuck orphan photo is low-impact |
| 9 | Camera permission denied | Fall back to `<input type="file" capture="environment">` file picker |
| 10 | Unsupported or in-app browser | Install gate detects and shows "Open in Safari/Chrome" instead of broken install flow |
| 11 | Export file too large for browser download | Warn above a threshold (~50 MB); for v1, hard-cap export at the last 1,000 meals — document if ever expanded |
| 12 | Import file malformed or schema mismatch | Validate `schema_version` + per-row shape; refuse the import, show which rows failed, leave existing data untouched |
| 13 | RLS policy regression (code lets a policy slip) | Supabase migration tests — a test that signs in as user A and tries to read user B's meals must fail on every PR |
| 14 | Edge function cold start adds latency | Acceptable for v1 (worst case ~2s added to a scan); revisit if it bites UX |
| 15 | User signs out while the Export is streaming | Abort the stream; downloaded partial file is deleted |

## Tech stack

| Layer | Pick |
| --- | --- |
| Framework | React + Vite |
| Language | TypeScript |
| Styling | Tailwind |
| State | Zustand + TanStack Query |
| Routing | React Router |
| Backend | Supabase (Postgres + Auth + Storage + Edge Functions) |
| Backend SDK | `supabase-js` |
| Edge function runtime | Deno (Supabase's default) |
| Search | Postgres `pg_trgm` on `label` |
| List virtualization | `@tanstack/virtual` |
| Service worker | Workbox |
| AI model | Gemini Flash (free tier) |
| Hosting | Cloudflare Pages or Vercel (Vite build) |
| Error logging | Console + opt-in Sentry |
| CI | GitHub Actions |

## Build phases

### Phase 0 — Scaffold (~1 week)
- Vite + React + TS project set up
- Routing + tab shell
- Supabase project created, schema + RLS policies written as migrations
- PWA manifest + Workbox service worker
- Deploy pipeline to Cloudflare Pages

**Exit**: blank app installs as a PWA, connects to Supabase.

### Phase 1 — MVP (~2 weeks)
- Camera capture + preprocess pipeline
- Supabase edge function (`scan`) calling Gemini
- One end-to-end scan: photo → AI → save meal + photo to Supabase
- Basic history list (newest first)
- Anonymous auth working on first launch

**Exit**: photo to saved meal, end to end.

### Phase 2 — v1 release (~2 weeks)
- Search + filters (Postgres `pg_trgm`)
- Edit + delete meal
- Settings screen (account, retention, export, import)
- Onboarding cards
- Error / empty / offline states
- Nightly `prune-photos` scheduled function
- Confidence chip and per-meal macros row on Result + Detail screens

**Exit**: shippable to real users.

### Phase 3 — v1.1 and beyond (ongoing)
- Offline cache (IndexedDB mirror of Supabase)
- Macro aggregation dashboards (daily totals, weekly charts, macro goals)
- Trends over time
- Model swap / fine-tuned own model (see "future AI plan" in `/projects/.../areas/calory.md`)
- Polish + a11y

## Repository layout

```
calory/
  src/                  # frontend React app
    screens/
    components/
    lib/supabase.ts
  supabase/
    migrations/         # SQL schema + RLS
    functions/
      scan/             # AI proxy edge function
      prune-photos/     # scheduled cleanup
  public/               # PWA manifest + icons
  docs/
    frontend.md
    backend.md
    architecture.md
```
