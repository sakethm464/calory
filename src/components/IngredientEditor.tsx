import { useState } from 'react'
import { parseIngredient } from '../lib/parse'
import type { Ingredient } from '../types/meal'

const describe = (i: Ingredient) => (i.grams !== null ? `${i.name} · ${i.grams}g` : i.name)

function AddRow({ onAdd }: { onAdd: (i: Ingredient) => void }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const commit = () => {
    const parsed = parseIngredient(text)
    if (parsed) onAdd(parsed)
    setText('')
    setOpen(false)
  }
  if (!open) {
    return (
      <button type="button" className="chip chip-add" onClick={() => setOpen(true)}>
        + Add
      </button>
    )
  }
  return (
    <input
      autoFocus
      value={text}
      placeholder="e.g. Rice 120g"
      aria-label="New ingredient"
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      className="w-40 rounded-full border border-pink bg-surface px-3 py-1.5 text-xs outline-none"
    />
  )
}

/** Chips with remove (×) and + Add. Ingredient edits never change the calorie total (Q36). */
export function IngredientChips({
  ingredients,
  onChange,
}: {
  ingredients: Ingredient[]
  onChange: (next: Ingredient[]) => void
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {ingredients.map((ing, idx) => (
        <span key={`${ing.name}-${idx}`} className="chip">
          {describe(ing)}
          <button
            type="button"
            aria-label={`Remove ${ing.name}`}
            className="ml-1 opacity-70"
            onClick={() => onChange(ingredients.filter((_, i) => i !== idx))}
          >
            ×
          </button>
        </span>
      ))}
      <AddRow onAdd={(i) => onChange([...ingredients, i])} />
    </div>
  )
}

/** Detail layout: rows with per-ingredient kcal, remove and add. */
export function IngredientList({
  ingredients,
  onChange,
  energy,
}: {
  ingredients: Ingredient[]
  onChange: (next: Ingredient[]) => void
  energy: (kcal: number) => string
}) {
  return (
    <div>
      <div className="flex flex-col">
        {ingredients.map((ing, idx) => (
          <div
            key={`${ing.name}-${idx}`}
            className="flex items-center justify-between border-b border-border-soft py-[11px] text-[13px]"
          >
            <div>
              {ing.name}
              {ing.grams !== null && <span className="ml-1.5 text-[11px] text-text-mute">{ing.grams}g</span>}
            </div>
            <div className="flex items-center gap-3">
              {ing.kcal !== null && (
                <span className="font-headline text-xs font-semibold text-warm">{energy(ing.kcal)}</span>
              )}
              <button
                type="button"
                aria-label={`Remove ${ing.name}`}
                className="text-text-mute"
                onClick={() => onChange(ingredients.filter((_, i) => i !== idx))}
              >
                ×
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="pt-3">
        <AddRow onAdd={(i) => onChange([...ingredients, i])} />
      </div>
    </div>
  )
}
