import type { Macros } from '../types/meal'
import { InlineEdit } from './InlineEdit'
import { parseAmount } from '../lib/parse'

const FIELDS: { key: keyof Macros; name: string }[] = [
  { key: 'protein_g', name: 'Protein' },
  { key: 'carbs_g', name: 'Carbs' },
  { key: 'fat_g', name: 'Fat' },
]

/** Always rendered. Null → muted "N/A"; tapping any tile opens an input to fill it manually. */
export function MacrosRow({ macros, onChange }: { macros: Macros; onChange: (next: Macros) => void }) {
  return (
    <div className="my-[18px] grid grid-cols-3 gap-2">
      {FIELDS.map(({ key, name }) => {
        const v = macros[key]
        return (
          <div key={key} className="rounded-[12px] bg-surface p-3 text-center">
            <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-text-mute">{name}</div>
            <InlineEdit
              ariaLabel={`${name} in grams`}
              value={v === null ? '' : String(v)}
              inputMode="decimal"
              placeholder="g"
              className="mt-1 block w-full text-center"
              inputClassName="text-center !px-1"
              onCommit={(t) => {
                const n = parseAmount(t)
                if (n !== undefined) onChange({ ...macros, [key]: n })
              }}
            >
              {v === null ? (
                <span className="font-headline text-base font-bold text-text-mute">N/A</span>
              ) : (
                <span className="font-headline text-base font-bold">
                  {v}
                  <span className="text-[10px] font-medium text-text-mute">g</span>
                </span>
              )}
            </InlineEdit>
          </div>
        )
      })}
    </div>
  )
}
