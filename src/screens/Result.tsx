import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { sanityFlags } from '../../functions/shared/scanSchema'
import { ConfidenceStars } from '../components/ConfidenceStars'
import { IngredientChips } from '../components/IngredientEditor'
import { InlineEdit } from '../components/InlineEdit'
import { parseAmount } from '../lib/parse'
import { MacrosRow } from '../components/MacrosRow'
import { useSaveMeal, useSettings } from '../hooks/data'
import { signedPhotoUrl } from '../lib/api'
import { queryKeys } from '../lib/queryKeys'
import { fromDisplayEnergy, toDisplayEnergy, unitLabel } from '../lib/units'
import { useScanStore } from '../stores/scanStore'

export function Result() {
  const navigate = useNavigate()
  const { draft, blob, thumbUrl, photoPath, patchDraft, reset, discard, ensurePhotoUploaded, setPendingUpload } =
    useScanStore()
  const { settings } = useSettings()
  const saveMeal = useSaveMeal()
  const [flagsAcknowledged, setFlagsAcknowledged] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // After a reload the in-memory blob is gone; the uploaded photo is shown via a signed URL.
  const resumedThumb = useQuery({
    queryKey: queryKeys.photoUrl(photoPath ?? ''),
    queryFn: () => signedPhotoUrl(draft!.mealId),
    enabled: !thumbUrl && !!photoPath && !!draft,
  })

  if (!draft) return <Navigate to="/photo" replace />
  const shownThumb = thumbUrl ?? resumedThumb.data ?? null

  const flags = sanityFlags({ calories: draft.calories, macros: draft.macros })
  const needsAck = flags.length > 0 && !flagsAcknowledged
  const labelOk = draft.label.trim().length > 0
  const canSave = labelOk && draft.calories !== null && !needsAck && !saveMeal.isPending

  const onDiscard = () => {
    void discard() // also deletes the uploaded photo
    navigate('/photo', { replace: true })
  }

  const save = async () => {
    if (!canSave || draft.calories === null) return
    setError(null)
    // The photo was uploaded at capture; make sure it is there (one retry), then reference it.
    const path = await ensurePhotoUploaded()
    try {
      await saveMeal.mutateAsync({
        id: draft.mealId,
        label: draft.label.trim(),
        calories: draft.calories,
        confidence: draft.confidence,
        ingredients: draft.ingredients,
        macros: draft.macros,
        notes: draft.notes.trim() || null,
        photo_path: path,
        source: draft.source,
        model: draft.model,
      })
    } catch {
      setError("Couldn't save. Check your connection and try again.")
      return
    }
    // Photo never made it to storage: meal is saved; Detail offers "Retry upload" while the blob lives.
    setPendingUpload(blob && !path ? { mealId: draft.mealId, blob } : null)
    const id = draft.mealId
    reset()
    navigate(`/history/${id}`, { replace: true })
  }

  return (
    <div className="mx-auto flex h-dvh max-w-md flex-col px-[22px] pt-[max(env(safe-area-inset-top),16px)]">
      <div className="flex items-center justify-between pb-4 pt-3">
        <button className="font-headline text-sm font-medium text-text-dim" onClick={onDiscard}>
          Discard
        </button>
        <span className="font-headline text-base font-bold">New meal</span>
        <button
          className="font-headline text-sm font-medium text-pink disabled:opacity-40"
          disabled={!canSave}
          onClick={() => void save()}
        >
          {saveMeal.isPending ? 'Saving…' : 'Save'}
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-auto pb-8">
        <div className="mb-[18px] flex items-center gap-3.5">
          <div className="h-[76px] w-[76px] shrink-0 overflow-hidden rounded-2xl bg-surface-2">
            {shownThumb && <img src={shownThumb} alt="" className="h-full w-full object-cover" />}
          </div>
          <div>
            <InlineEdit
              ariaLabel="Calories"
              value={draft.calories === null ? '' : String(toDisplayEnergy(draft.calories, settings.units))}
              inputMode="numeric"
              placeholder={unitLabel(settings.units)}
              inputClassName="w-32 text-2xl"
              onCommit={(t) => {
                const n = parseAmount(t, 0)
                if (n !== undefined) patchDraft({ calories: n === null ? null : fromDisplayEnergy(n, settings.units) })
              }}
            >
              <span className="text-calorie-grad flex items-baseline gap-1.5 font-headline text-[40px] font-extrabold leading-none tracking-[-0.03em]">
                {draft.calories === null ? '—' : toDisplayEnergy(draft.calories, settings.units)}
                <span className="text-sm font-medium text-text-dim [-webkit-text-fill-color:var(--color-text-dim)]">
                  {unitLabel(settings.units)}
                </span>
              </span>
            </InlineEdit>
            <ConfidenceStars confidence={draft.confidence} />
          </div>
        </div>

        {flags.length > 0 && (
          <div role="alert" className="mb-4 rounded-xl border border-warm/30 bg-warm/10 p-3 text-xs text-warm">
            <p className="mb-1 font-semibold">These numbers look unusual — please double-check.</p>
            <ul className="list-disc pl-4">
              {flags.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            {!flagsAcknowledged && (
              <button className="mt-2 font-semibold underline" onClick={() => setFlagsAcknowledged(true)}>
                They look right
              </button>
            )}
          </div>
        )}

        <div className="mb-4">
          <span className="field-label">Meal</span>
          <InlineEdit
            ariaLabel="Meal name"
            value={draft.label}
            placeholder="What did you eat?"
            className="field block"
            onCommit={(t) => patchDraft({ label: t.trim() })}
          >
            {draft.label || <span className="text-text-mute">Add a name…</span>}
          </InlineEdit>
        </div>

        <MacrosRow macros={draft.macros} onChange={(macros) => patchDraft({ macros })} />

        <div className="mb-4">
          <span className="field-label">Ingredients</span>
          <IngredientChips ingredients={draft.ingredients} onChange={(ingredients) => patchDraft({ ingredients })} />
        </div>

        <div className="mb-4">
          <span className="field-label">Notes</span>
          <InlineEdit
            ariaLabel="Notes"
            value={draft.notes}
            multiline
            placeholder="Add a note…"
            className="field block"
            onCommit={(notes) => patchDraft({ notes })}
          >
            {draft.notes || <span className="text-text-mute">Add a note…</span>}
          </InlineEdit>
        </div>

        {error && (
          <p role="alert" className="text-center text-xs text-red">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}
