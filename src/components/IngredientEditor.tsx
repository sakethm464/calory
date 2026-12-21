import { useState } from 'react'
import { parseIngredient } from '../lib/parse'
import type { Ingredient } from '../types/meal'
import { Icon, IconTile } from './ui'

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
        + Add missing food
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
      className="w-52 rounded-field border border-pink bg-surface px-3 py-2 text-base outline-none"
    />
  )
}

/** Rows with per-ingredient kcal, remove and add. Ingredient edits never change the calorie total (Q36). */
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
            className="flex items-center gap-3 border-b border-border-soft py-2.5 text-sm"
          >
            <IconTile name="meal" className="h-9 w-9" />
            <div className="min-w-0 flex-1">
              <div className="font-medium">{ing.name}</div>
              {ing.grams !== null && <div className="mt-0.5 text-xs text-text-mute">{ing.grams} g</div>}
            </div>
            {ing.kcal !== null && <span className="font-headline text-[13px] font-semibold">{energy(ing.kcal)}</span>}
            <button
              type="button"
              aria-label={`Remove ${ing.name}`}
              className="-mr-2 flex h-9 w-9 items-center justify-center text-text-mute"
              onClick={() => onChange(ingredients.filter((_, i) => i !== idx))}
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        ))}
      </div>
      <div className="pt-2">
        <AddRow onAdd={(i) => onChange([...ingredients, i])} />
      </div>
    </div>
  )
}
