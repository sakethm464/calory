// Nightly cleanup: (1) delete photos older than each user's retention (default 7 days) and clear
// meals.photo_path; (2) delete orphaned uploads (no meal row after 3 days). Idempotent — a failed night is caught by the next run.
// Invoke on a schedule with the service-role key (see README → Scheduling prune-photos).
import { createClient } from '@supabase/supabase-js'

const DEFAULT_RETENTION_DAYS = 7
const DAY_MS = 86_400_000
const BATCH = 500

Deno.serve(async (req) => {
  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !serviceKey) return new Response('unavailable', { status: 503 })
  // Only the service role may call this.
  if (req.headers.get('authorization') !== `Bearer ${serviceKey}`) {
    return new Response('unauthorized', { status: 401 })
  }

  const admin = createClient(url, serviceKey)
  const { data: settings } = await admin.from('user_settings').select('user_id, photo_retention_days')
  const retention = new Map<string, number>(
    (settings ?? []).map((s: { user_id: string; photo_retention_days: number }) => [
      s.user_id,
      s.photo_retention_days,
    ]),
  )
  const minRetention = Math.min(DEFAULT_RETENTION_DAYS, ...retention.values())
  const cutoff = new Date(Date.now() - minRetention * DAY_MS).toISOString()

  let pruned = 0
  for (;;) {
    const { data: rows, error } = await admin
      .from('meals')
      .select('id, user_id, created_at, photo_path')
      .not('photo_path', 'is', null)
      .lt('created_at', cutoff)
      .limit(BATCH)
    if (error) return new Response(error.message, { status: 500 })
    if (!rows || rows.length === 0) break

    const expired = rows.filter(
      (m: { user_id: string; created_at: string }) =>
        Date.now() - new Date(m.created_at).getTime() >
        (retention.get(m.user_id) ?? DEFAULT_RETENTION_DAYS) * DAY_MS,
    )
    if (expired.length === 0) break // remaining rows are within their (longer) retention

    const paths = expired.map((m: { photo_path: string }) => m.photo_path)
    const { error: rmError } = await admin.storage.from('meal-photos').remove(paths)
    if (rmError) return new Response(rmError.message, { status: 500 })
    const { error: upError } = await admin
      .from('meals')
      .update({ photo_path: null })
      .in('id', expired.map((m: { id: string }) => m.id))
    if (upError) return new Response(upError.message, { status: 500 })

    pruned += expired.length
    if (expired.length < rows.length) break
  }

  // Orphans: uploaded at capture but never attached to a meal (grace period covers in-progress drafts).
  let orphans = 0
  const { data: orphanRows } = await admin.rpc('orphan_photos', { p_older_than: '3 days' })
  const names = (orphanRows ?? []).map((r: { name: string }) => r.name)
  if (names.length > 0) {
    const { error: orphanError } = await admin.storage.from('meal-photos').remove(names)
    if (!orphanError) orphans = names.length
  }

  return new Response(JSON.stringify({ pruned, orphans }), { headers: { 'content-type': 'application/json' } })
})
