import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ConfidenceStars } from '../components/ConfidenceStars'
import { IngredientList } from '../components/IngredientEditor'
import { InlineEdit } from '../components/InlineEdit'
import { parseAmount } from '../lib/parse'
import { MacrosRow } from '../components/MacrosRow'
import { ConfirmSheet } from '../components/Sheet'
import { useDeleteMeal, usePhotoUrl, useMeal, useSettings, useUpdateMeal, useUploadPhoto } from '../hooks/data'
import { longWhen, withinRetention } from '../lib/dates'
import { fromDisplayEnergy, toDisplayEnergy, unitLabel } from '../lib/units'
import { useScanStore } from '../stores/scanStore'

/** Read view with tap-to-edit on every field (auto-saves on blur). Q34: no separate Edit mode. */
export function Detail() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const meal = useMeal(id)
  const { settings } = useSettings()
  const update = useUpdateMeal(id)
  const del = useDeleteMeal()
  const upload = useUploadPhoto()
  const pending = useScanStore((s) => s.pendingUpload)
  const setPending = useScanStore((s) => s.setPendingUpload)
  const photo = usePhotoUrl(meal.data, settings.photo_retention_days)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const back = () => navigate('/history', { replace: true })

  if (meal.isPending) return <p className="p-10 text-center text-sm text-text-mute">Loading…</p>
  if (meal.isError || !meal.data) {
    return (
      <div role="alert" className="flex min-h-dvh flex-col items-center justify-center gap-4 p-8 text-center">
        <p className="text-sm text-text-dim">Couldn't find that meal.</p>
        <button className="btn btn-outline" onClick={back}>
          Back to history
        </button>
      </div>
    )
  }

  const m = meal.data
  const units = settings.units
  const photoExpired =
    m.source === 'photo' && !m.photo_path && !withinRetention(m.created_at, settings.photo_retention_days)
  const needsRetry = pending?.mealId === m.id && !m.photo_path

  return (
    <div className="mx-auto flex h-dvh max-w-md flex-col px-[22px] pt-[max(env(safe-area-inset-top),16px)]">
      <div className="flex items-center justify-between pb-2.5 pt-3.5">
        <button
          aria-label="Back"
          onClick={() => navigate(-1)}
          className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-surface"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-auto pb-6">
        {photo.data && (
          <img src={photo.data} alt={m.label} className="mb-5 mt-1 aspect-square w-full rounded-[20px] object-cover" />
        )}
        {photoExpired && (
          <p className="mb-5 rounded-[14px] bg-surface p-3 text-center text-xs text-text-mute">
            Photo removed after {settings.photo_retention_days} days
          </p>
        )}
        {needsRetry && pending && (
          <div role="alert" className="mb-5 rounded-[14px] border border-warm/30 bg-warm/10 p-3 text-center text-xs text-warm">
            <p className="mb-2">The photo didn't upload.</p>
            <button
              className="btn btn-outline !py-2 !text-xs"
              disabled={upload.isPending}
              onClick={() =>
                upload.mutate({ mealId: m.id, blob: pending.blob }, { onSuccess: () => setPending(null) })
              }
            >
              {upload.isPending ? 'Uploading…' : 'Retry upload'}
            </button>
          </div>
        )}

        <InlineEdit
          ariaLabel="Meal name"
          value={m.label}
          className="block w-full"
          inputClassName="text-xl"
          onCommit={(t) => t.trim() && update.mutate({ label: t.trim() })}
        >
          <h1 className="mb-1 font-headline text-[22px] font-bold tracking-tight">{m.label}</h1>
        </InlineEdit>
        <p className="mb-3.5 text-xs text-text-mute">
          {longWhen(m.created_at)} · from {m.source}
        </p>

        <InlineEdit
          ariaLabel="Calories"
          value={String(toDisplayEnergy(m.calories, units))}
          inputMode="numeric"
          inputClassName="w-36 text-3xl"
          onCommit={(t) => {
            const n = parseAmount(t, 0)
            if (n !== undefined && n !== null) update.mutate({ calories: fromDisplayEnergy(n, units) })
          }}
        >
          <span className="text-calorie-grad flex items-baseline gap-1.5 font-headline text-[44px] font-extrabold leading-none tracking-[-0.03em]">
            {toDisplayEnergy(m.calories, units)}
            <span className="text-[15px] font-medium text-text-dim [-webkit-text-fill-color:var(--color-text-dim)]">
              {unitLabel(units)}
            </span>
          </span>
        </InlineEdit>
        <ConfidenceStars confidence={m.confidence} model={m.model} />

        <MacrosRow macros={m.macros} onChange={(macros) => update.mutate({ macros })} />

        <h2 className="mb-2.5 mt-5 font-headline text-xs font-semibold uppercase tracking-[0.08em] text-text-mute">
          Ingredients
        </h2>
        <IngredientList
          ingredients={m.ingredients}
          onChange={(ingredients) => update.mutate({ ingredients })}
          energy={(k) => `${toDisplayEnergy(k, units)} ${unitLabel(units)}`}
        />

        <h2 className="mb-2.5 mt-5 font-headline text-xs font-semibold uppercase tracking-[0.08em] text-text-mute">
          Notes
        </h2>
        <InlineEdit
          ariaLabel="Notes"
          value={m.notes ?? ''}
          multiline
          placeholder="Add a note…"
          className="field block"
          onCommit={(t) => update.mutate({ notes: t.trim() || null })}
        >
          {m.notes || <span className="text-text-mute">Add a note…</span>}
        </InlineEdit>

        {update.isError && (
          <p role="alert" className="mt-3 text-center text-xs text-red">
            Couldn't save that change.
          </p>
        )}

        <div className="pb-4 pt-6">
          <button className="btn btn-danger-outline w-full" onClick={() => setConfirmDelete(true)}>
            Delete meal
          </button>
        </div>
      </div>

      {confirmDelete && (
        <ConfirmSheet
          title="Delete this meal?"
          body="The meal and its photo will be permanently removed."
          confirmLabel="Delete"
          danger
          busy={del.isPending}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => del.mutate(m, { onSuccess: back, onSettled: () => setConfirmDelete(false) })}
        />
      )}
    </div>
  )
}
