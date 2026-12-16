import { useState, type ReactNode } from 'react'
import { useSession } from '../hooks/data'
import { signInWithPassword, signUp } from '../lib/auth'
import { neonConfigured } from '../lib/neon'

/** Shows the app only to a signed-in user; otherwise a sign-in / create-account form. */
export function SessionGate({ children }: { children: ReactNode }) {
  const { data, isPending, isError, refetch } = useSession()

  if (data) return <>{children}</>

  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-4 px-8 text-center">
      <div className="font-headline text-5xl font-bold tracking-tight">
        <span className="text-pink">Cal</span>ory
      </div>
      {isPending && <p className="text-sm text-text-mute">Getting things ready…</p>}
      {isError && (
        <>
          <p className="text-sm text-text-dim">
            {neonConfigured
              ? "Couldn't connect. Check your connection and try again."
              : 'The backend is not configured. See "Run locally" in the README.'}
          </p>
          <button className="btn btn-primary" onClick={() => void refetch()}>
            Try again
          </button>
        </>
      )}
      {data === null && <AuthForm onDone={() => void refetch()} />}
    </div>
  )
}

function AuthForm({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<'create' | 'signin'>('create')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (mode === 'create') await signUp(email.trim(), password)
      else await signInWithPassword(email.trim(), password)
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="w-full space-y-3">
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
      <button type="button" className="btn btn-ghost w-full" onClick={() => setMode(mode === 'create' ? 'signin' : 'create')}>
        {mode === 'create' ? 'I already have an account' : 'Create a new account'}
      </button>
    </form>
  )
}
