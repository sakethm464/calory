-- Calory schema on Neon: meals, user_settings, scan_counters + RLS and grants.
-- Requires Neon Auth (neon_auth schema) and the Data API (auth.user_id(), `authenticated` role).

create extension if not exists pg_trgm;

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------- meals
create table public.meals (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default (auth.user_id())::uuid references neon_auth."user"(id) on delete cascade,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  label        text not null check (char_length(label) between 1 and 200),
  calories     integer not null check (calories >= 0),
  confidence   real check (confidence between 0 and 1),
  ingredients  jsonb not null default '[]' check (jsonb_typeof(ingredients) = 'array'),
  -- always an object with three nullable keys: {protein_g, carbs_g, fat_g}
  macros       jsonb not null default '{"protein_g":null,"carbs_g":null,"fat_g":null}'
               check (jsonb_typeof(macros) = 'object'),
  notes        text,
  -- '{user_id}/{meal_id}.jpg' in the meal-photos bucket
  photo_path   text check (photo_path = user_id::text || '/' || id::text || '.jpg'),
  source       text not null check (source in ('photo', 'manual')),
  model        text
);

create index meals_user_created_at_idx on public.meals (user_id, created_at desc);
create index meals_label_trgm_idx on public.meals using gin (label gin_trgm_ops);

create trigger meals_set_updated_at
  before update on public.meals
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- user_settings
create table public.user_settings (
  user_id    uuid primary key default (auth.user_id())::uuid references neon_auth."user"(id) on delete cascade,
  units      text not null default 'kcal' check (units in ('kcal', 'kj')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger user_settings_set_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- scan_counters (50/day cap)
-- Day is UTC. Users may read their own counter; only the scan function (database owner) writes.
create table public.scan_counters (
  user_id uuid not null references neon_auth."user"(id) on delete cascade,
  date    date not null,
  count   integer not null default 0 check (count >= 0),
  primary key (user_id, date)
);

-- Atomic increment. Returns the new count, or null when the cap is already reached.
create function public.increment_scan(p_user uuid, p_date date, p_limit integer)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  new_count integer;
begin
  insert into public.scan_counters as c (user_id, date, count)
  values (p_user, p_date, 1)
  on conflict (user_id, date)
  do update set count = c.count + 1
  where c.count < p_limit
  returning c.count into new_count;
  return new_count;
end;
$$;

-- ---------------------------------------------------------------- row-level security
alter table public.meals enable row level security;
alter table public.user_settings enable row level security;
alter table public.scan_counters enable row level security;

create policy "own meals" on public.meals for all to authenticated
  using ((select auth.user_id())::uuid = user_id)
  with check ((select auth.user_id())::uuid = user_id);

create policy "own settings" on public.user_settings for all to authenticated
  using ((select auth.user_id())::uuid = user_id)
  with check ((select auth.user_id())::uuid = user_id);

create policy "read own scan counters" on public.scan_counters for select to authenticated
  using ((select auth.user_id())::uuid = user_id);

-- ---------------------------------------------------------------- grants
-- Signed-in users only. The `anonymous` role gets nothing.
revoke all on public.meals, public.user_settings, public.scan_counters from public, anonymous, authenticated;
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.meals, public.user_settings to authenticated;
grant select on public.scan_counters to authenticated;
revoke all on function public.increment_scan(uuid, date, integer) from public, anonymous, authenticated;
