// Applies migrations/*.sql that haven't run yet, each in its own transaction.
// Usage: npm run migrate   (reads DATABASE_URL_UNPOOLED from the environment / .env.local)
import { readdir, readFile } from 'node:fs/promises'
import pg from 'pg'

const connectionString = process.env.DATABASE_URL_UNPOOLED
if (!connectionString) throw new Error('DATABASE_URL_UNPOOLED is not set (run `neon env pull`)')

const client = new pg.Client({ connectionString })
await client.connect()
try {
  await client.query(
    'create table if not exists public.schema_migrations (name text primary key, applied_at timestamptz not null default now())',
  )
  // Keep the bookkeeping table out of reach of the Data API.
  await client.query('revoke all on public.schema_migrations from public, anonymous, authenticated')
  await client.query('alter table public.schema_migrations enable row level security')

  const done = new Set((await client.query('select name from public.schema_migrations')).rows.map((r) => r.name))
  for (const name of (await readdir('migrations')).filter((f) => f.endsWith('.sql')).sort()) {
    if (done.has(name)) continue
    await client.query('begin')
    try {
      await client.query(await readFile(`migrations/${name}`, 'utf8'))
      await client.query('insert into public.schema_migrations (name) values ($1)', [name])
      await client.query('commit')
    } catch (e) {
      await client.query('rollback')
      throw e
    }
    console.log(`applied ${name}`)
  }
} finally {
  await client.end()
}
