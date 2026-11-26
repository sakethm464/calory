# Calory

Mobile-first PWA: photo of a meal → calorie estimate → searchable history.
React + Vite + TypeScript · Tailwind v4 · Zustand + TanStack Query · Supabase (Auth, Postgres, Storage, Edge Functions) · Gemini Flash.

Docs: [architecture](docs/architecture.md) · [frontend](docs/frontend.md) · [backend](docs/backend.md) · [plan & assumptions](docs/assumptions-and-plan.md)

## Run locally

```sh
npm install
cp .env.example .env.local     # fill in the Supabase URL + anon key
npm run dev
```

The app is gated behind PWA install. On a laptop, add `VITE_SKIP_INSTALL_GATE=true` to `.env.local` (dev builds only).

Scripts: `dev` · `build` · `lint` · `test` · `preview`

## Supabase

```sh
supabase start                         # local stack (needs Docker); applies supabase/migrations
supabase status -o env                 # API_URL / ANON_KEY / SERVICE_ROLE_KEY for .env.local
supabase secrets set GOOGLE_API_KEY=…  # Gemini key — lives ONLY in the function env, never in the client
supabase functions deploy scan
supabase functions deploy prune-photos
```

Optional function env: `GEMINI_MODEL` (default `gemini-2.5-flash` — verify it is current), `SCAN_DAILY_LIMIT` (50), `ALLOWED_ORIGIN` (default `*`; set to the app origin in production).

Anonymous sign-ins must be enabled (`supabase/config.toml` does this locally; enable them in the dashboard for a hosted project).

### Tests

- `npm test` — unit tests (always run).
- RLS tests (`supabase/tests/rls.test.ts`) run only when `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` are set; CI starts a local stack and sets them.

### Scheduling prune-photos

Call the function nightly with the service-role key (it rejects anything else). It deletes expired photos and also orphaned uploads (photos uploaded at capture that never got saved as a meal, after 3 days). With `pg_cron` + `pg_net`:

```sql
select cron.schedule('prune-photos', '0 3 * * *', $$
  select net.http_post(
    url := 'https://<project-ref>.supabase.co/functions/v1/prune-photos',
    headers := jsonb_build_object('Authorization', 'Bearer ' || '<service-role-key>')
  );
$$);
```

(Store the key in Vault rather than inline for a real deployment.)

## Deploy

Static Vite build (`npm run build` → `dist/`). Host needs an SPA fallback to `/index.html` (Cloudflare Pages and Vercel both do this by default for Vite). Hosting choice is still open — see the plan doc.
