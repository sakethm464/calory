# Backend

Everything that lives off the phone: Neon (auth, Postgres, object storage, functions) and the Gemini Flash call.

## Pieces

| Piece | What it does | Where |
| --- | --- | --- |
| Neon Auth | Email + password accounts. No anonymous accounts; signing in is required | `src/lib/auth.ts` |
| Data API | The client reads and writes its own rows; RLS enforces ownership | `src/lib/api.ts`, `migrations/` |
| `scan` Function | Verifies the user, applies the 50/day cap, calls Gemini. Holds `GOOGLE_API_KEY`; model set by `GEMINI_MODEL` | `functions/scan.ts` |
| `photos` Function | Upload, view, delete and wipe the caller's photos | `functions/photos.ts` |
| `meal-photos` bucket | Private. One JPEG per meal at `{user_id}/{meal_id}.jpg` | `neon.ts` |

## Schema

`meals`, `user_settings` (units) and `scan_counters`, defined in `migrations/0001_init.sql`. `user_id` references `neon_auth."user"` and defaults to the caller.

## Access control

- Each table has RLS keyed on `auth.user_id()`. Only the `authenticated` role has grants; `anonymous` has none.
- Clients can read their scan counter but not write it. `increment_scan` is not executable through the Data API.
- Function URLs are public. Both Functions verify the Neon Auth JWT and take the user id only from it.
- `tests/rls.test.ts` checks all of the above with two users.

## Scan flow

1. Client sends the preprocessed JPEG (base64, max 2 MB) with its token.
2. `scan` verifies the token and increments the daily counter (429 at the cap).
3. Gemini is called (`GEMINI_MODEL`, default `gemini-3.8-flash`); the response is validated against `functions/shared/scanSchema.ts`.

## Retention

Photos are kept until the meal is deleted or the user wipes their data. There is no scheduled deletion.

## Export / import / wipe

Run from the client (`src/lib/dataTransfer.ts`) under the user's own permissions. Export includes up to the latest 1,000 meals with their photos.
