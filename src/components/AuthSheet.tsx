import { useState } from 'react'
import { convertToAccount, signInWithPassword } from '../lib/auth'
import { Sheet } from './Sheet'

type Mode = 'create' | 'signin'

/**
 * create: converts the anonymous user (same id → data kept).
 * signin: existing account. Anonymous data can't merge (Q46) so we warn when `hasLocalData`.
 */
export function AuthSheet({
  initialMode = 'create',
  anonymous,
  onClose,
  onDone,
}: {
  initialMode?: Mode
  anonymous: boolean
  onClose: () => void
  onDone: () => void
}) {
  const [mode, setMode] = useState<Mode>(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (mode === 'create') await convertToAccount(email.trim(), password)
      else await signInWithPassword(email.trim(), password)
      onDone()
    } catch (err) {
      // On failure the anonymous session stays alive (failure #7).
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet title={mode === 'create' ? 'Create account' : 'Sign in'} onClose={onClose}>
      <div className="mb-4 inline-flex rounded-xl border border-border bg-surface p-1 text-xs">
        {(['create', 'signin'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`rounded-[9px] px-4 py-2 font-headline font-semibold ${mode === m ? 'bg-pink-grad text-white' : 'text-text-dim'}`}
          >
            {m === 'create' ? 'Create account' : 'I have an account'}
          </button>
        ))}
      </div>

      {mode === 'signin' && anonymous && (
        <p className="mb-4 rounded-xl border border-warm/30 bg-warm/10 p-3 text-xs text-warm">
          Signing in to an existing account replaces this guest session. Meals saved as a guest can't be merged — export
          them first if you want to keep them.
        </p>
      )}
      {mode === 'create' && (
        <p className="mb-4 text-xs text-text-dim">Your meals stay exactly where they are — they just get an account.</p>
      )}

      <form onSubmit={submit} className="space-y-3">
        <input
          type="email"
          required
          autoComplete="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="field"
        />
        <input
          type="password"
          required
          minLength={8}
          autoComplete={mode === 'create' ? 'new-password' : 'current-password'}
          placeholder="Password (8+ characters)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="field"
        />
        {error && (
          <p role="alert" className="text-xs text-red">
            {error}
          </p>
        )}
        <button className="btn btn-primary w-full" disabled={busy}>
          {busy ? 'Working…' : mode === 'create' ? 'Create account' : 'Sign in'}
        </button>
      </form>
    </Sheet>
  )
}
