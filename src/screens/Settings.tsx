import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ConfirmSheet, Sheet } from '../components/Sheet'
import { Icon, IconTile, type IconName } from '../components/ui'
import { useScanUsage, useSession, useSettings, useUpdateSettings } from '../hooks/data'
import { signOut } from '../lib/auth'
import {
  buildExport,
  downloadJson,
  importAll,
  wipeAll,
} from '../lib/dataTransfer'
import { EXPORT_MEAL_CAP, parseImport, type ParsedImport } from '../lib/importFile'
import { DAILY_SCAN_LIMIT } from '../types/meal'
import { useScanStore } from '../stores/scanStore'
import { useUiStore } from '../stores/uiStore'

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="mb-6">
      <h2 className="eyebrow mb-1">{label}</h2>
      {children}
    </section>
  )
}

function Row({
  icon,
  label,
  hint,
  value,
  danger,
  onClick,
}: {
  icon: IconName
  label: string
  hint?: string
  value?: ReactNode
  danger?: boolean
  onClick?: () => void
}) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag onClick={onClick} className="flex w-full items-center gap-3 border-b border-border-soft py-3 text-left text-sm">
      <IconTile name={icon} />
      <div className={`min-w-0 flex-1 truncate font-semibold ${danger ? 'text-red' : ''}`}>
        {label}
        {hint && <small className="mt-0.5 block truncate text-xs font-normal text-text-mute">{hint}</small>}
      </div>
      {value && <span className={`text-[13px] ${onClick ? 'font-medium text-pink' : 'text-text-dim'}`}>{value}</span>}
      {onClick && (
        <span className="text-text-mute">
          <Icon name="chevron" size={16} />
        </span>
      )}
    </Tag>
  )
}

type Dialog =
  | null
  | { kind: 'signout' }
  | { kind: 'wipe1' }
  | { kind: 'wipe2' }
  | { kind: 'import'; data: ParsedImport }
  | { kind: 'message'; title: string; body: string }

export function Settings() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const session = useSession().data
  const { settings } = useSettings()
  const update = useUpdateSettings()
  const usage = useScanUsage()
  const resetOnboarding = useUiStore((s) => s.resetOnboarding)
  const fileRef = useRef<HTMLInputElement>(null)
  const exportAbort = useRef<AbortController | null>(null)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [busy, setBusy] = useState(false)

  if (!session) return null
  const close = () => setDialog(null)
  const msg = (title: string, body: string) => setDialog({ kind: 'message', title, body })

  const doExport = async () => {
    exportAbort.current = new AbortController()
    setBusy(true)
    try {
      const out = await buildExport(session.userId, settings, exportAbort.current.signal)
      downloadJson(out, `calory-export-${new Date().toISOString().slice(0, 10)}.json`)
      if (out.meals.length >= EXPORT_MEAL_CAP) {
        msg('Export capped', `Exports include your most recent ${EXPORT_MEAL_CAP} meals.`)
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') msg('Export failed', 'Please check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  const onFile = async (file: File | undefined) => {
    if (!file) return
    const parsed = parseImport(await file.text())
    if (!parsed.ok) {
      const rows = parsed.badRows.slice(0, 5).map((r) => `Row ${r.index + 1}: ${r.reason}`).join('\n')
      msg('Import refused', `${parsed.error}${rows ? `\n${rows}` : ''}\nYour existing data is untouched.`)
      return
    }
    setDialog({ kind: 'import', data: parsed.data })
  }

  const run = async (fn: () => Promise<void>, failTitle: string) => {
    setBusy(true)
    try {
      await fn()
      close()
    } catch {
      msg(failTitle, 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const refreshAll = () => qc.invalidateQueries()

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="screen-pad pb-3">
        <h1 className="flex min-h-12 items-center font-headline text-[22px] font-bold tracking-tight">Profile</h1>
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-[22px]">
        <Group label="Account">
          <Row icon="profile" label={session.email ?? 'Your account'} hint="Signed in" />
          <Row
            icon="units"
            label="Units"
            value={settings.units === 'kj' ? 'kJ' : 'kcal'}
            onClick={() => update.mutate({ units: settings.units === 'kcal' ? 'kj' : 'kcal' })}
          />
        </Group>

        <div className="mb-3 rounded-card bg-tint p-4">
          <h2 className="font-headline text-[15px] font-semibold">Scans today</h2>
          <p className="mt-1.5 text-[13px] text-text-dim">
            {usage.data ?? 0} of {DAILY_SCAN_LIMIT} scans used today
          </p>
        </div>

        <button
          className="mb-6 block w-full rounded-card bg-ink p-4 text-left text-white disabled:opacity-60"
          disabled={busy}
          onClick={() => void doExport()}
        >
          <span className="flex items-center gap-2 font-headline text-[15px] font-semibold">
            <Icon name="download" size={18} />
            Export all data
          </span>
          <span className="mt-1.5 block text-[13px] text-white/75">Download as JSON</span>
        </button>

        <Group label="Data">
          <Row icon="upload" label="Import from backup" onClick={() => fileRef.current?.click()} />
          <Row icon="trash" label="Wipe all data" danger onClick={() => setDialog({ kind: 'wipe1' })} />
        </Group>

        <Group label="About">
          <Row
            icon="replay"
            label="Re-run onboarding"
            onClick={() => {
              resetOnboarding()
              navigate('/onboarding')
            }}
          />
          <Row icon="info" label="Version" value="1.0.0 · gemini-flash" />
        </Group>

        <button className="btn btn-tint w-full" onClick={() => setDialog({ kind: 'signout' })}>
          <Icon name="signout" size={18} />
          Sign out
        </button>

        <p className="px-5 pb-5 pt-4 text-center text-[11px] text-text-mute">
          Calorie numbers are AI estimates, not medical advice.
        </p>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          void onFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      {dialog?.kind === 'signout' && (
        <ConfirmSheet
          title="Sign out?"
          body="You'll be signed out on this device. Your data stays in your account."
          confirmLabel="Sign out"
          busy={busy}
          onCancel={close}
          onConfirm={() =>
            void run(async () => {
              await useScanStore.getState().discard() // don't leave an unsaved meal for the next user
              await signOut()
              qc.clear()
              window.location.assign('/')
            }, 'Sign out failed')
          }
        />
      )}

      {dialog?.kind === 'import' && (
        <Sheet title="Import backup" onClose={close}>
          <p className="mb-5 text-sm leading-relaxed text-text-dim">
            {dialog.data.meals.length} meals found. <b>Merge</b> adds them to your history. <b>Replace</b> deletes
            everything you have now first.
          </p>
          <div className="flex flex-col gap-2.5">
            {(['merge', 'replace'] as const).map((mode) => (
              <button
                key={mode}
                disabled={busy}
                className={`btn w-full ${mode === 'merge' ? 'btn-primary' : 'btn-danger-outline'}`}
                onClick={() =>
                  void run(async () => {
                    const r = await importAll(session.userId, (dialog as { data: ParsedImport }).data, mode)
                    await refreshAll()
                    setTimeout(
                      () =>
                        msg(
                          'Import complete',
                          `${r.imported} meals imported${r.photosFailed ? `, ${r.photosFailed} photos skipped` : ''}.`,
                        ),
                      0,
                    )
                  }, 'Import failed')
                }
              >
                {busy ? 'Importing…' : mode === 'merge' ? 'Merge' : 'Replace everything'}
              </button>
            ))}
            <button className="btn btn-ghost" onClick={close} disabled={busy}>
              Cancel
            </button>
          </div>
        </Sheet>
      )}

      {dialog?.kind === 'wipe1' && (
        <ConfirmSheet
          title="Wipe all data?"
          body="This deletes every meal, photo and setting. It can't be undone."
          confirmLabel="Continue"
          danger
          onCancel={close}
          onConfirm={() => setDialog({ kind: 'wipe2' })}
        />
      )}
      {dialog?.kind === 'wipe2' && (
        <ConfirmSheet
          title="Really delete everything?"
          body="Last chance. Consider exporting a backup first."
          confirmLabel="Delete everything"
          danger
          busy={busy}
          onCancel={close}
          onConfirm={() => void run(async () => { await wipeAll(session.userId); await refreshAll() }, 'Wipe failed')}
        />
      )}

      {dialog?.kind === 'message' && (
        <Sheet title={dialog.title} onClose={close}>
          <p className="mb-5 whitespace-pre-line text-sm leading-relaxed text-text-dim">{dialog.body}</p>
          <button className="btn btn-primary w-full" onClick={close}>
            OK
          </button>
        </Sheet>
      )}
    </div>
  )
}
