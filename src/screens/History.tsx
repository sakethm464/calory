import { defaultRangeExtractor, useVirtualizer, type Range } from '@tanstack/react-virtual'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMeals, useSettings } from '../hooks/data'
import { dayHeader, dayKey, timeOfDay } from '../lib/dates'
import type { MealFilters } from '../lib/queryKeys'
import { toDisplayEnergy, unitLabel } from '../lib/units'
import { useFiltersStore } from '../stores/filtersStore'
import type { Meal } from '../types/meal'

type Item = { type: 'header'; key: string; label: string } | { type: 'meal'; meal: Meal }

const RANGES: { id: MealFilters['range']; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This week' },
  { id: 'month', label: 'This month' },
]

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

export function History() {
  const navigate = useNavigate()
  const { settings } = useSettings()
  const f = useFiltersStore()
  const [panel, setPanel] = useState(false)
  const [text, setText] = useState(f.q)
  const debounced = useDebounced(text, 150)
  useEffect(() => f.set({ q: debounced }), [debounced]) // eslint-disable-line

  const filters: MealFilters = { q: f.q, range: f.range, kcalMax: f.kcalMax, source: f.source }
  const query = useMeals(filters)
  const filtered = f.q !== '' || f.range !== 'all' || f.kcalMax !== null || f.source !== 'all'

  const items = useMemo<Item[]>(() => {
    const out: Item[] = []
    let last = ''
    for (const meal of query.data?.pages.flat() ?? []) {
      const key = dayKey(meal.created_at)
      if (key !== last) {
        out.push({ type: 'header', key, label: dayHeader(key) })
        last = key
      }
      out.push({ type: 'meal', meal })
    }
    return out
  }, [query.data])

  const headerIdx = useMemo(() => items.flatMap((it, i) => (it.type === 'header' ? [i] : [])), [items])
  const activeSticky = useRef(0)
  const scrollRef = useRef<HTMLDivElement>(null)

  const rangeExtractor = useCallback(
    (range: Range) => {
      activeSticky.current = [...headerIdx].reverse().find((i) => range.startIndex >= i) ?? 0
      return [...new Set([activeSticky.current, ...defaultRangeExtractor(range)])].sort((a, b) => a - b)
    },
    [headerIdx],
  )

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (i) => (items[i]?.type === 'header' ? 38 : 64),
    overscan: 8,
    rangeExtractor,
  })
  const virtualItems = virtualizer.getVirtualItems()

  const lastVisible = virtualItems[virtualItems.length - 1]?.index ?? 0
  useEffect(() => {
    if (lastVisible >= items.length - 6 && query.hasNextPage && !query.isFetchingNextPage) {
      void query.fetchNextPage()
    }
  }, [lastVisible, items.length, query])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="screen-pad pb-3 pt-3.5">
        <h1 className="mb-3.5 font-headline text-[26px] font-bold tracking-tight">History</h1>
        <label className="flex items-center gap-2.5 rounded-[12px] border border-border bg-surface px-3.5 py-2.5 text-sm text-text-mute">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <path d="M21 21l-4.35-4.35" />
          </svg>
          <input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Search meals"
            aria-label="Search meals"
            className="w-full bg-transparent text-text outline-none placeholder:text-text-mute"
          />
        </label>
      </div>

      <div className="flex gap-1.5 overflow-x-auto px-[22px] pb-3.5">
        {RANGES.map((r) => (
          <Chip key={r.id} active={f.range === r.id} onClick={() => f.set({ range: r.id })}>
            {r.label}
          </Chip>
        ))}
        <Chip active={f.kcalMax === 500} onClick={() => f.set({ kcalMax: f.kcalMax === 500 ? null : 500 })}>
          {'< 500 kcal'}
        </Chip>
        <Chip active={panel || f.source !== 'all'} onClick={() => setPanel((p) => !p)}>
          Filters
        </Chip>
      </div>

      {panel && (
        <div className="mx-[22px] mb-3 space-y-3 rounded-[14px] border border-border bg-surface p-4 text-sm">
          <label className="block">
            <span className="field-label">
              Max calories: {f.kcalMax === null ? 'any' : `${toDisplayEnergy(f.kcalMax, settings.units)} ${unitLabel(settings.units)}`}
            </span>
            <input
              type="range"
              min={100}
              max={2000}
              step={50}
              value={f.kcalMax ?? 2000}
              onChange={(e) => f.set({ kcalMax: Number(e.target.value) >= 2000 ? null : Number(e.target.value) })}
              className="w-full accent-pink"
            />
          </label>
          <div>
            <span className="field-label">Source</span>
            <div className="flex gap-1.5">
              {(['all', 'photo', 'manual'] as const).map((s) => (
                <Chip key={s} active={f.source === s} onClick={() => f.set({ source: s })}>
                  {s === 'all' ? 'All' : s === 'photo' ? 'Photo' : 'Manual'}
                </Chip>
              ))}
            </div>
          </div>
        </div>
      )}

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto px-[22px] pb-2.5">
        {query.isPending ? (
          <p className="py-10 text-center text-sm text-text-mute">Loading…</p>
        ) : query.isError ? (
          <div role="alert" className="py-10 text-center">
            <p className="mb-4 text-sm text-text-dim">Couldn't load your meals.</p>
            <button className="btn btn-outline" onClick={() => void query.refetch()}>
              Retry
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center">
            <p className="mb-1 font-headline text-lg font-semibold">{filtered ? 'No matches' : 'No meals yet'}</p>
            <p className="mb-5 text-sm text-text-mute">
              {filtered ? 'Try a different search or clear the filters.' : 'Snap your first plate to start your history.'}
            </p>
            {filtered ? (
              <button
                className="btn btn-outline"
                onClick={() => {
                  f.clear()
                  setText('')
                }}
              >
                Clear filters
              </button>
            ) : (
              <button className="btn btn-primary" onClick={() => navigate('/photo')}>
                Scan a meal
              </button>
            )}
          </div>
        ) : (
          <div style={{ height: virtualizer.getTotalSize(), position: 'relative', width: '100%' }}>
            {virtualItems.map((v) => {
              const item = items[v.index]
              if (!item) return null
              const sticky = item.type === 'header' && activeSticky.current === v.index
              return (
                <div
                  key={v.key}
                  data-index={v.index}
                  ref={virtualizer.measureElement}
                  style={
                    sticky
                      ? { position: 'sticky', top: 0, zIndex: 1 }
                      : { position: 'absolute', top: 0, left: 0, width: '100%', transform: `translateY(${v.start}px)` }
                  }
                >
                  {item.type === 'header' ? (
                    <div className="bg-bg pb-2 pt-3.5 font-headline text-[11px] font-semibold uppercase tracking-[0.1em] text-text-mute">
                      {item.label}
                    </div>
                  ) : (
                    <button
                      onClick={() => navigate(`/history/${item.meal.id}`)}
                      className="flex w-full items-center justify-between border-b border-border-soft py-3.5 text-left"
                    >
                      <div className="min-w-0 pr-3">
                        <div className="truncate font-headline text-sm font-semibold">{item.meal.label}</div>
                        <div className="text-[11px] text-text-mute">
                          {timeOfDay(item.meal.created_at)} · {item.meal.source}
                        </div>
                      </div>
                      <div className="shrink-0 font-headline text-base font-bold text-warm">
                        {toDisplayEnergy(item.meal.calories, settings.units)}
                        <span className="ml-0.5 text-[10px] font-medium text-text-mute">{unitLabel(settings.units)}</span>
                      </div>
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
        {query.isFetchingNextPage && <p className="py-3 text-center text-xs text-text-mute">Loading more…</p>}
      </div>
    </div>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 whitespace-nowrap rounded-full border px-3.5 py-[7px] font-headline text-xs font-semibold ${
        active ? 'border-transparent bg-pink text-white' : 'border-border bg-surface text-text-dim'
      }`}
    >
      {children}
    </button>
  )
}
