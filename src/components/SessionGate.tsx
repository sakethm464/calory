import { useState, type ReactNode } from 'react'
import { useSession } from '../hooks/data'
import { signInWithPassword, signUp } from '../lib/auth'
import { neonConfigured } from '../lib/neon'
import { Brand, IconTile } from './ui'

/** Shows the app only to a signed-in user; otherwise a sign-in / create-account form. */
export function SessionGate({ children }: { children: ReactNode }) {
  const { data, isPending, isError, refetch } = useSession()

  if (data) return <>{children}</>

  return (
    <div className="screen-pad mx-auto flex min-h-dvh max-w-md flex-col pb-[max(env(safe-area-inset-bottom),24px)]">
      <Brand className="flex min-h-12 items-center justify-center text-lg" />
      {isPending && (
        <div className="flex flex-1 flex-col items-center justify-center gap-5 pb-20 text-center" role="status">
          <IconTile name="meal" className="h-16 w-16" />
          <div>
            <h1 className="mb-1.5 font-headline text-xl font-bold tracking-tight">Getting things ready…</h1>
            <p className="text-[13px] text-text-dim">Checking your account</p>
          </div>
          <div className="h-1 w-40 overflow-hidden rounded-full bg-tint">
            <div className="animate-load-slide h-full w-2/5 rounded-full bg-pink" />
          </div>
        </div>
      )}
      {isError && (
        <div className="flex flex-1 flex-col items-center justify-center gap-5 pb-20 text-center" role="alert">
          <IconTile name="info" className="h-16 w-16" />
          <p className="max-w-xs text-sm text-text-dim">
            {neonConfigured
              ? "Couldn't connect. Check your connection and try again."
              : 'The backend is not configured. See "Run locally" in the README.'}
          </p>
          <button className="btn btn-primary" onClick={() => void refetch()}>
            Try again
          </button>
        </div>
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
    <form onSubmit={submit} className="flex w-full flex-1 flex-col gap-3 pt-6">
      <IconTile name="check" className="h-12 w-12" />
      <h1 className="mt-4 whitespace-pre-line font-headline text-[28px] font-bold leading-[1.2] tracking-tight">
        {mode === 'create' ? 'Save your\nfirst meal' : 'Welcome\nback'}
      </h1>
      <p className="mb-4 text-sm leading-relaxed text-text-dim">
        {mode === 'create' ? 'Create an account to keep your meal history.' : 'Sign in to see your meal history.'}
      </p>
      <input
        type="email"
        required
        autoComplete="email"
        placeholder="Email"
        aria-label="Email"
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
        aria-label="Password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="field"
      />
      {error && (
        <p role="alert" className="text-xs text-red">
          {error}
        </p>
      )}
      <button className="btn btn-primary mt-2 w-full" disabled={busy}>
        {busy ? 'Working…' : mode === 'create' ? 'Create account' : 'Sign in'}
      </button>
      <button type="button" className="btn btn-tint w-full" onClick={() => setMode(mode === 'create' ? 'signin' : 'create')}>
        {mode === 'create' ? 'I already have an account' : 'Create a new account'}
      </button>
    </form>
  )
}
