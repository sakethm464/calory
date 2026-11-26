import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { AuthSheet } from '../components/AuthSheet'
import { ConfirmSheet, Sheet } from '../components/Sheet'
import { useScanUsage, useSession, useSettings, useUpdateSettings } from '../hooks/data'
import { signOut } from '../lib/auth'
import {
  buildExport,
  downloadJson,
  importAll,
  wipeAll,
} from '../lib/dataTransfer'
import { EXPORT_MEAL_CAP, parseImport, type ParsedImport } from '../lib/importFile'
import { RETENTION_OPTIONS, DAILY_SCAN_LIMIT } from '../types/meal'
import { useUiStore } from '../stores/uiStore'

const Chev = () => (
  <svg className="text-text-mute" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
    <path d="M9 18l6-6-6-6" />
  </svg>
)

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <div className="px-1 pb-2 font-headline text-[11px] font-semibold uppercase tracking-[0.08em] text-text-mute">
        {label}
      </div>
      <div className="mb-[18px] overflow-hidden rounded-[14px] border border-border bg-surface">{children}</div>
    </>
  )
}

function Row({
  label,
  hint,
  value,
  danger,
  onClick,
  chevron = true,
}: {
  label: string
  hint?: string
  value?: ReactNode
  danger?: boolean
  onClick?: () => void
  chevron?: boolean
}) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      onClick={onClick}
      className="flex w-full items-center justify-between border-b border-border-soft px-4 py-3.5 text-left text-sm last:border-b-0"
    >
      <div className={`font-medium ${danger ? 'text-red' : ''}`}>
        {label}
        {hint && <small className="mt-0.5 block text-[11px] font-normal text-text-mute">{hint}</small>}
      </div>
      <div className="flex items-center gap-1.5 text-[13px] text-text-dim">
        {value}
        {onClick && chevron && <Chev />}
      </div>
    </Tag>
  )
}

type Dialog =
  | null
  | { kind: 'auth' }
  | { kind: 'signout' }
  | { kind: 'wipe1' }
  | { kind: 'wipe2' }
  | { kind: 'import'; data: ParsedImport }
  | { kind: 'retention' }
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
  const anonymous = session.isAnonymous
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
      <div className="screen-pad pb-5 pt-3.5">
        <h1 className="font-headline text-[26px] font-bold tracking-tight">Settings</h1>
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-[22px]">
        <Group label="Account">
          <div className="flex items-center gap-3 border-b border-border-soft p-4">
            <div className="flex h-[42px] w-[42px] items-center justify-center rounded-[12px] bg-pink-grad font-headline text-base font-bold">
              {(session.email ?? 'G')[0].toUpperCase()}
            </div>
            <div>
              <div className="font-headline text-sm font-semibold">{anonymous ? 'Guest user' : session.email}</div>
              <div className="mt-0.5 text-[11px] text-text-mute">
                {anonymous ? 'Sign in to sync across devices' : 'Signed in'}
              </div>
            </div>
          </div>
          {anonymous ? (
            <Row label="Sign in or create account" onClick={() => setDialog({ kind: 'auth' })} />
          ) : null}
          <Row label="Sign out" danger onClick={() => setDialog({ kind: 'signout' })} />
        </Group>

        <Group label="Preferences">
          <Row
            label="Units"
            value={settings.units === 'kj' ? 'kJ' : 'kcal'}
            onClick={() => update.mutate({ units: settings.units === 'kcal' ? 'kj' : 'kcal' })}
          />
          <Row
            label="Photo retention"
            hint={`Auto-delete photos older than ${settings.photo_retention_days} days`}
            value={`${settings.photo_retention_days} days`}
            onClick={() => setDialog({ kind: 'retention' })}
          />
          <Row
            label="Scans today"
            chevron={false}
            value={`${usage.data ?? 0} of ${DAILY_SCAN_LIMIT} scans used today`}
          />
        </Group>

        <Group label="Data">
          <Row label="Export all data" hint="Download as JSON" onClick={() => void doExport()} />
          <Row label="Import from backup" onClick={() => fileRef.current?.click()} />
          <Row label="Wipe all data" danger onClick={() => setDialog({ kind: 'wipe1' })} />
        </Group>

        <Group label="About">
          <Row
            label="Re-run onboarding"
            onClick={() => {
              resetOnboarding()
              navigate('/onboarding')
            }}
          />
          <Row label="Version" chevron={false} value="1.0.0 · gemini-flash" />
        </Group>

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

      {dialog?.kind === 'auth' && (
        <AuthSheet
          anonymous={anonymous}
          onClose={close}
          onDone={() => {
            close()
            void refreshAll()
          }}
        />
      )}

      {dialog?.kind === 'signout' && (
        <ConfirmSheet
          title="Sign out?"
          body={
            anonymous
              ? "You're a guest, so signing out permanently loses your meals. Export them first, or create an account."
              : "You'll be signed out on this device. Your data stays in your account."
          }
          confirmLabel="Sign out"
          danger={anonymous}
          busy={busy}
          onCancel={close}
          onConfirm={() => void run(async () => { await signOut(); await refreshAll() }, 'Sign out failed')}
        />
      )}

      {dialog?.kind === 'retention' && (
        <Sheet title="Photo retention" onClose={close}>
          <div className="space-y-2">
            {RETENTION_OPTIONS.map((d) => (
              <button
                key={d}
                className={`btn w-full ${settings.photo_retention_days === d ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => {
                  update.mutate({ photo_retention_days: d })
                  close()
                }}
              >
                {d} {d === 1 ? 'day' : 'days'}
              </button>
            ))}
          </div>
        </Sheet>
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
