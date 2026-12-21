import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { sanityFlags } from '../../functions/shared/scanSchema'
import { ConfidenceStars } from '../components/ConfidenceStars'
import { IngredientList } from '../components/IngredientEditor'
import { TopBar } from '../components/ui'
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
  const [savedId, setSavedId] = useState<string | null>(null)

  // Clear the draft only once savedId has rendered; clearing it first hits the no-draft redirect below.
  useEffect(() => {
    if (savedId) reset()
  }, [savedId, reset])

  // After a reload the in-memory blob is gone; the uploaded photo is shown via a signed URL.
  const resumedThumb = useQuery({
    queryKey: queryKeys.photoUrl(photoPath ?? ''),
    queryFn: () => signedPhotoUrl(draft!.mealId),
    enabled: !thumbUrl && !!photoPath && !!draft,
  })

  if (savedId) return <Navigate to={`/history/${savedId}`} replace />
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
    setSavedId(draft.mealId)
  }

  return (
    <div className="screen-pad mx-auto flex h-dvh max-w-md flex-col">
      <TopBar
        title={draft.source === 'manual' ? 'Add meal' : 'Review meal'}
        right={
          <button className="min-h-11 text-text-dim" onClick={onDiscard}>
            Discard
          </button>
        }
      />

      <div className="-mx-[22px] min-h-0 flex-1 overflow-auto px-[22px] pb-6 pt-3">
        {shownThumb && (
          <div className="relative mb-2.5 h-40 overflow-hidden rounded-card bg-tint">
            <img src={shownThumb} alt="Your meal" className="h-full w-full object-cover" />
            {draft.source === 'photo' && (
              <span className="eyebrow absolute left-2.5 top-2.5 rounded-full bg-surface px-2.5 py-1">
                Photo estimate
              </span>
            )}
          </div>
        )}

        <div className="mb-4 rounded-card bg-tint p-4">
          <InlineEdit
            ariaLabel="Calories"
            value={draft.calories === null ? '' : String(toDisplayEnergy(draft.calories, settings.units))}
            inputMode="numeric"
            placeholder={unitLabel(settings.units)}
            className="block w-full"
            inputClassName="!text-2xl"
            onCommit={(t) => {
              const n = parseAmount(t, 0)
              if (n !== undefined) patchDraft({ calories: n === null ? null : fromDisplayEnergy(n, settings.units) })
            }}
          >
            <span className="flex items-baseline justify-between">
              <span className="font-headline text-[34px] font-bold leading-none tracking-tight">
                {draft.calories === null ? '—' : toDisplayEnergy(draft.calories, settings.units)}
              </span>
              <span className="text-[13px] text-pink">{unitLabel(settings.units)}</span>
            </span>
          </InlineEdit>
          <ConfidenceStars confidence={draft.confidence} />
        </div>

        {flags.length > 0 && (
          <div role="alert" className="mb-4 rounded-field bg-cream p-3.5 text-xs text-warm">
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
          <span className="section-title">Meal</span>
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
          <span className="section-title">Ingredients</span>
          <IngredientList
            ingredients={draft.ingredients}
            onChange={(ingredients) => patchDraft({ ingredients })}
            energy={(k) => `${toDisplayEnergy(k, settings.units)} ${unitLabel(settings.units)}`}
          />
        </div>

        <div className="mb-4">
          <span className="section-title">Notes</span>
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
      <button
        className="btn btn-primary mb-[max(env(safe-area-inset-bottom),20px)] mt-2 w-full shrink-0"
        disabled={!canSave}
        onClick={() => void save()}
      >
        {saveMeal.isPending ? 'Saving…' : 'Save meal'}
      </button>
    </div>
  )
}
