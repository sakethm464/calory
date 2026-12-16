# Calory

Mobile-first PWA: photo of a meal → calorie estimate → searchable history.
React + Vite + TypeScript · Tailwind v4 · Zustand + TanStack Query · Neon (Auth, Postgres + Data API, Object Storage, Functions) · Gemini Flash.

Docs: [backend](docs/backend.md) · [architecture](docs/architecture.md) · [frontend](docs/frontend.md) · [plan & assumptions](docs/assumptions-and-plan.md)

## Run locally

```sh
npm install
neon link && neon env pull      # writes Neon variables to the git-ignored .env.local
npm run dev
```

Add the client values to `.env.local`. All three are public and end up in the bundle:

```sh
# The branch base URL with NO username or password. The build fails if it has one.
VITE_NEON_DATABASE_URL=https://ep-<endpoint>.<region>.aws.neon.tech/neondb
VITE_SCAN_URL=     # neon functions get scan
VITE_PHOTOS_URL=   # neon functions get photos
```

The app is gated behind PWA install. On a laptop, set `VITE_SKIP_INSTALL_GATE=true` (dev builds only). Signing in is required.

Scripts: `dev` · `build` · `lint` · `test` · `typecheck:functions` · `test:rls` · `migrate` · `preview`

## Backend

`neon.ts` declares Auth, the Data API, the `meal-photos` bucket and the `scan` and `photos` Functions.

```sh
npm run migrate                      # apply migrations/*.sql
neon deploy --env .env.local         # apply neon.ts and deploy the Functions
```

`GOOGLE_API_KEY` (Gemini) must be set **in the shell** running `neon deploy`. Do not put it in a file.

```powershell
$env:GOOGLE_API_KEY = Read-Host "Gemini key"; neon deploy --env .env.local
```

The scan model defaults to `gemini-3.8-flash`. To use another, set `GEMINI_MODEL` in the same shell before deploying. Deploying without it goes back to the default.

Set `ALLOWED_ORIGIN` the same way to the app's origin in production (default `*`), and add that origin to Neon Auth: `neon neon-auth domain add https://…`.

### Tests

- `npm test` — unit tests.
- `npm run test:rls` — access-control tests against the linked Neon branch. Creates two throwaway users and deletes them afterwards. Not run in CI.

## Known limits

- Photos are kept until the meal is deleted or data is wiped. There is no scheduled cleanup, so a photo from a capture that was abandoned by closing the app stays in storage until a wipe.

## Deploy the app

Static Vite build (`npm run build` → `dist/`). The host needs an SPA fallback to `/index.html`. Hosting choice is still open.
