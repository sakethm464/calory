// Date helpers. Display/grouping uses the device timezone; the server stores UTC (Q41).

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

/** Monday-start week. */
export function startOfWeek(d: Date): Date {
  const day = (d.getDay() + 6) % 7
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - day)
}

export function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1)
}

export function rangeStart(range: 'all' | 'today' | 'week' | 'month', now = new Date()): Date | null {
  if (range === 'today') return startOfDay(now)
  if (range === 'week') return startOfWeek(now)
  if (range === 'month') return startOfMonth(now)
  return null
}

/** Local-day key, e.g. "2026-11-24". */
export function dayKey(iso: string): string {
  const d = new Date(iso)
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export function dayHeader(key: string, now = new Date()): string {
  const [y, m, d] = key.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  const diff = Math.round((startOfDay(now).getTime() - date.getTime()) / 86_400_000)
  const fmt = (o: Intl.DateTimeFormatOptions) => date.toLocaleDateString(undefined, o)
  if (diff === 0) return `Today · ${fmt({ weekday: 'short', month: 'short', day: 'numeric' })}`
  if (diff === 1) return 'Yesterday'
  return fmt({ weekday: 'short', month: 'short', day: 'numeric' })
}

export function timeOfDay(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

export function longWhen(iso: string, now = new Date()): string {
  const d = new Date(iso)
  const diff = Math.round((startOfDay(now).getTime() - startOfDay(d).getTime()) / 86_400_000)
  const day =
    diff === 0
      ? 'Today'
      : diff === 1
        ? 'Yesterday'
        : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  return `${day}, ${timeOfDay(iso)}`
}

/** UTC day used by the scan cap. */
export function utcToday(now = new Date()): string {
  return now.toISOString().slice(0, 10)
}

/** Is the photo still inside its retention window? */
export function withinRetention(createdAt: string, days: number, now = new Date()): boolean {
  return now.getTime() - new Date(createdAt).getTime() <= days * 86_400_000
}
