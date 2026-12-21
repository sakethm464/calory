import { useRef, useState, type ReactNode } from 'react'

interface Props {
  value: string
  onCommit: (next: string) => void
  /** What to render when not editing. */
  children: ReactNode
  inputMode?: 'text' | 'numeric' | 'decimal'
  multiline?: boolean
  placeholder?: string
  className?: string
  inputClassName?: string
  ariaLabel: string
}

/** Tap to edit; commits on blur / Enter, cancels on Escape. Used for every editable field. */
export function InlineEdit({
  value,
  onCommit,
  children,
  inputMode = 'text',
  multiline,
  placeholder,
  className = '',
  inputClassName = '',
  ariaLabel,
}: Props) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const cancelled = useRef(false)

  const begin = () => {
    cancelled.current = false
    setDraft(value)
    setEditing(true)
  }
  const finish = () => {
    setEditing(false)
    if (!cancelled.current && draft !== value) onCommit(draft)
  }

  if (!editing) {
    return (
      <button type="button" onClick={begin} aria-label={ariaLabel} className={`text-left ${className}`}>
        {children}
      </button>
    )
  }

  const common = {
    autoFocus: true,
    value: draft,
    placeholder,
    'aria-label': ariaLabel,
    onChange: (e: { target: { value: string } }) => setDraft(e.target.value),
    onBlur: finish,
    className: `w-full rounded-field border border-pink bg-surface px-3 py-2 text-base text-text outline-none ${inputClassName}`,
  }

  return multiline ? (
    <textarea
      {...common}
      rows={3}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          cancelled.current = true
          e.currentTarget.blur()
        }
      }}
    />
  ) : (
    <input
      {...common}
      inputMode={inputMode}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          cancelled.current = true
          e.currentTarget.blur()
        }
      }}
    />
  )
}
