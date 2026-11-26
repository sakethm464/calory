-- Photos are uploaded at capture time, before the meal row exists. If the user never saves
-- (closes the app, discards offline, …) the object is orphaned. The nightly prune job asks for
-- objects older than a grace period that no meal references, then deletes them.
create or replace function public.orphan_photos(p_older_than interval)
returns table (name text)
language sql
security definer
set search_path = ''
as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'meal-photos'
    and o.created_at < now() - p_older_than
    and not exists (select 1 from public.meals m where m.photo_path = o.name)
  limit 1000;
$$;

revoke all on function public.orphan_photos(interval) from public, anon, authenticated;
grant execute on function public.orphan_photos(interval) to service_role;
