-- Calory schema: meals, user_settings, scan_counters + RLS, photo bucket + storage policies.

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------- helpers
create or replace function public.set_updated_at()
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
  user_id      uuid not null references auth.users(id) on delete cascade,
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
  photo_path   text,             -- '{user_id}/{meal_id}.jpg' in meal-photos; null once pruned
  source       text not null check (source in ('photo', 'manual')),
  model        text
);

create index meals_user_created_at_idx on public.meals (user_id, created_at desc);
create index meals_label_trgm_idx on public.meals using gin (label extensions.gin_trgm_ops);

create trigger meals_set_updated_at
  before update on public.meals
  for each row execute function public.set_updated_at();

alter table public.meals enable row level security;

create policy "users read their own meals"
  on public.meals for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "users insert their own meals"
  on public.meals for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "users update their own meals"
  on public.meals for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "users delete their own meals"
  on public.meals for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------- user_settings
create table public.user_settings (
  user_id              uuid primary key references auth.users(id) on delete cascade,
  units                text not null default 'kcal' check (units in ('kcal', 'kj')),
  photo_retention_days integer not null default 7 check (photo_retention_days between 1 and 365),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create trigger user_settings_set_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();

alter table public.user_settings enable row level security;

create policy "users read their own settings"
  on public.user_settings for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "users insert their own settings"
  on public.user_settings for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "users update their own settings"
  on public.user_settings for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "users delete their own settings"
  on public.user_settings for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------- scan_counters (50/day cap)
-- Day is UTC. Users may read their own counter; only the scan function (service role) writes.
create table public.scan_counters (
  user_id uuid not null references auth.users(id) on delete cascade,
  date    date not null,
  count   integer not null default 0 check (count >= 0),
  primary key (user_id, date)
);

alter table public.scan_counters enable row level security;

create policy "users read their own scan counters"
  on public.scan_counters for select to authenticated
  using ((select auth.uid()) = user_id);
-- no insert/update/delete policies: clients cannot write.

-- Atomic increment. Returns the new count, or null when the cap is already reached.
create or replace function public.increment_scan(p_user uuid, p_date date, p_limit integer)
returns integer
language plpgsql
security definer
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

revoke all on function public.increment_scan(uuid, date, integer) from public, anon, authenticated;
grant execute on function public.increment_scan(uuid, date, integer) to service_role;

-- ---------------------------------------------------------------- storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('meal-photos', 'meal-photos', false, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

-- Objects live at '{user_id}/{meal_id}.jpg'; the first folder must be the caller's uid.
create policy "users read their own photos"
  on storage.objects for select to authenticated
  using (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "users upload their own photos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "users update their own photos"
  on storage.objects for update to authenticated
  using (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "users delete their own photos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
