import type { ReactNode } from 'react'

/** Bottom sheet over a dimmed backdrop. */
export function Sheet({ children, onClose, title }: { children: ReactNode; onClose?: () => void; title?: string }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60" onClick={onClose} role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up w-full max-w-md rounded-t-[28px] border border-border-soft bg-bg-2 p-6 pb-[max(env(safe-area-inset-bottom),24px)] shadow-card"
      >
        {title && <h2 className="mb-3 font-headline text-xl font-bold tracking-tight">{title}</h2>}
        {children}
      </div>
    </div>
  )
}

export function ConfirmSheet({
  title,
  body,
  confirmLabel,
  danger,
  busy,
  onConfirm,
  onCancel,
}: {
  title: string
  body: string
  confirmLabel: string
  danger?: boolean
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <Sheet title={title} onClose={onCancel}>
      <p className="mb-5 text-sm leading-relaxed text-text-dim">{body}</p>
      <div className="flex gap-2.5">
        <button className="btn btn-outline flex-1" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button className={`btn flex-1 ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm} disabled={busy}>
          {busy ? 'Working…' : confirmLabel}
        </button>
      </div>
    </Sheet>
  )
}
