import type { ReactNode } from 'react'

const PATHS = {
  back: <path d="M15 18l-6-6 6-6" />,
  chevron: <path d="M9 18l6-6-6-6" />,
  close: <path d="M18 6L6 18M6 6l12 12" />,
  check: <path d="M20 6L9 17l-5-5" />,
  plus: <path d="M12 5v14M5 12h14" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-4-4" />
    </>
  ),
  meal: <path d="M5 3v5a3 3 0 0 0 6 0V3M8 3v18M19 21V3c-2.5 1-4 3.5-4 7v3h4" />,
  history: <path d="M4 20h16M7 16v-5M12 16V5M17 16V9" />,
  profile: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M5 21v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1" />
    </>
  ),
  camera: (
    <>
      <path d="M22 18a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h3l2-3h6l2 3h3a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </>
  ),
  edit: <path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" />,
  lock: (
    <>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </>
  ),
  units: <path d="M4 7h16M4 12h10M4 17h6" />,
  download: <path d="M12 3v12M7 10l5 5 5-5M4 21h16" />,
  upload: <path d="M12 15V3M7 8l5-5 5 5M4 21h16" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14" />,
  signout: <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />,
  replay: <path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5" />,
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8v.01" />
    </>
  ),
}

export type IconName = keyof typeof PATHS

export function Icon({ name, size = 20, strokeWidth = 1.7 }: { name: IconName; size?: number; strokeWidth?: number }) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[name]}
    </svg>
  )
}

/** Pale-pink rounded square holding an icon. */
export function IconTile({ name, className = 'h-10 w-10' }: { name: IconName; className?: string }) {
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-[10px] bg-tint text-pink ${className}`}>
      <Icon name={name} />
    </span>
  )
}

export function Brand({ className = '' }: { className?: string }) {
  return (
    <div className={`font-headline font-bold tracking-tight ${className}`}>
      <span className="text-pink">Cal</span>ory
    </div>
  )
}

/** Centred title with optional left and right actions. */
export function TopBar({ title, left, right }: { title: string; left?: ReactNode; right?: ReactNode }) {
  return (
    <div className="grid min-h-12 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 text-[13px]">
      <div className="flex justify-start">{left}</div>
      <span className="font-headline text-sm font-semibold">{title}</span>
      <div className="flex justify-end">{right}</div>
    </div>
  )
}

export function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button aria-label="Back" onClick={onClick} className="-ml-3 flex h-11 w-11 items-center justify-center">
      <Icon name="back" />
    </button>
  )
}

/** Segmented control: pale-pink track, stronger pink for the selected option. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: readonly { id: T; label: string }[]
  value: T
  onChange: (id: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-[10px] bg-tint p-[3px]">
      {options.map((o) => (
        <button
          key={o.id}
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={`min-h-9 flex-1 whitespace-nowrap rounded-[8px] px-2 font-headline text-xs ${
            value === o.id ? 'bg-tint-2 font-semibold' : 'font-medium text-text-dim'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
