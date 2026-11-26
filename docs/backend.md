# Calory — Backend

Everything that lives off the phone: Supabase (auth, database, storage, edge functions) and the Gemini Flash AI call.

## Scope

- Supabase project holds all meal rows, photo files, user accounts, settings
- Supabase edge function proxies AI calls so the API key never leaves the server
- Row-level security locks data to its owning user
- Nightly job prunes old photos

Out of scope here: UI, camera, client-side preprocessing — all in `frontend.md`.

## Supabase pieces

| Piece | What it holds | Where |
| --- | --- | --- |
| `meals` table | One row per saved meal | Postgres |
| `meal-photos` bucket | One JPEG per meal, keyed by meal uuid | Storage |
| `user_settings` table | One row per user (units, photo retention pref) | Postgres |
| Users | Account records (email, password hash) | Auth |
| `scan` edge function | AI proxy — accepts photo, calls Gemini, returns JSON | Edge Functions |
| `prune-photos` scheduled function | Nightly job deleting photos older than 7 days | Edge Functions |

## Data model

### `meals` table

```sql
create table meals (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  label        text not null,
  calories     integer not null,
  confidence   real,
  ingredients  jsonb not null default '[]',
  macros       jsonb,
  notes        text,
  photo_path   text,            -- key into meal-photos bucket, null after 7 days
  source       text not null,   -- 'photo' or 'manual'
  model        text             -- which AI returned this (e.g. 'gemini-flash')
);

create index meals_user_created_at_idx on meals (user_id, created_at desc);
create index meals_label_trgm_idx on meals using gin (label gin_trgm_ops);
```

### Photos

Private storage bucket `meal-photos`, one file per meal, keyed by the meal uuid + `.jpg`. Only readable by the signed-in user who owns the file. Scheduled function deletes files older than 7 days and clears the corresponding `photo_path` on the meal row. Deleting a meal row triggers deletion of its photo too.

### `user_settings`

Small table, one row per user: `units` (kcal/kJ), `photo_retention_days` (default 7). Same `user_id` foreign key + RLS as `meals`.

### Row-level security

```sql
alter table meals enable row level security;

create policy "users read their own meals"
  on meals for select using (auth.uid() = user_id);

create policy "users insert their own meals"
  on meals for insert with check (auth.uid() = user_id);

-- same shape for update + delete, and matching policies on the storage bucket
```

### Migrations

SQL files in `supabase/migrations/`, timestamped, apply in order on deploy. Every schema change goes in as a migration.

## AI inference

### Model

**Gemini Flash** (Google). Free tier: 1,500 requests/day and 15 req/min across the whole project. Supports image input, returns structured JSON.

### Edge function flow

1. Client sends preprocessed JPEG (base64) + user id to the `scan` edge function
2. Edge function checks the per-user daily scan cap (50/day); returns 429 if exceeded
3. Edge function calls Gemini's REST API with the `GOOGLE_API_KEY` env var
4. Gemini returns JSON matching the schema
5. Edge function validates + forwards to client

### Prompt + response schema

```
system: You are a nutrition estimator. Given a photo of a meal, return ONLY JSON matching this schema:
{
  "label": string,                     // 2–4 words
  "calories_kcal": integer,
  "confidence": number,                // 0–1
  "ingredients": [
    { "name": string, "grams": number|null, "kcal": number|null }
  ],
  "macros": {
    "protein_g": number|null, "carbs_g": number|null, "fat_g": number|null
  }
}
If you cannot identify the meal, set confidence to 0 and return your best guess.
```

Use Gemini's JSON mode to enforce the schema server-side; validate again client-side (defense in depth).

### Fallback

- Network error, parse failure, or Gemini 429 → client shows inline error with Retry + Enter manually
- Manual entry opens the Result screen pre-filled with the photo, empty fields, `source: 'manual'`

## Privacy, security, cost

### What leaves the device

Only the preprocessed JPEG + meal rows + photos, all uploaded to your Supabase project under your user id.

### What never leaves

EXIF/GPS data (stripped during preprocessing), the Gemini API key (lives only in the edge function), analytics (none in v1).

### API key handling

The Google API key lives only inside the Supabase edge function as an env var. Never in the browser, never in version control.

### Cost

$0 during v1. Gemini Flash free tier covers 1,500 scans/day across all users. Supabase free tier covers 500 MB Postgres, 1 GB Storage, 50k monthly users, 500k edge function invocations/month.

### Abuse guardrails

- Daily scan cap of 50/user enforced in the edge function
- Edge function rejects image payloads larger than 2 MB
- Supabase auth rate-limits sign-up spam automatically

### Content-safety disclaimer

App shows on first run that calorie numbers are estimates, not medical advice.

## Export format

Settings → Export runs a query against the user's meals + downloads their photos, bundled into one JSON file:

```json
{
  "schema_version": 1,
  "exported_at": "2026-11-23T...",
  "user_id": "<uuid>",
  "meals": [ /* meal rows */ ],
  "photos": { "<meal_id>.jpg": "<base64 jpeg>" },
  "settings": { ... }
}
```

Import: merge upserts by `id`; replace wipes first. Everything runs under the current user id — RLS means a user can't overwrite anyone else's data, regardless of what the file claims.
