import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, type ReactNode } from 'react'
import { useSession } from '../hooks/data'
import { supabase, supabaseConfigured } from '../lib/supabase'

/** Creates the anonymous session on first launch and resets caches when the user changes. */
export function SessionGate({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const { data, isPending, isError, refetch } = useSession()
  const lastUser = useRef<string | null>(null)

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      const id = session?.user.id ?? null
      const changed = id !== lastUser.current
      lastUser.current = id
      if (event === 'USER_UPDATED' || (changed && event !== 'INITIAL_SESSION')) {
        void qc.invalidateQueries()
      }
    })
    return () => sub.subscription.unsubscribe()
  }, [qc])

  if (data) return <>{children}</>

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-8 text-center">
      <div className="font-headline text-5xl font-bold tracking-tight">
        <span className="text-pink">Cal</span>ory
      </div>
      {isPending && <p className="text-sm text-text-mute">Getting things ready…</p>}
      {isError && (
        <>
          <p className="text-sm text-text-dim">
            {supabaseConfigured
              ? "Couldn't connect. Check your connection and try again."
              : 'Supabase is not configured. Copy .env.example to .env.local and fill in the keys.'}
          </p>
          <button className="btn btn-primary" onClick={() => void refetch()}>
            Try again
          </button>
        </>
      )}
    </div>
  )
}
