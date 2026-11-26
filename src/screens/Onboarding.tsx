import { useNavigate } from 'react-router-dom'
import { useUiStore } from '../stores/uiStore'

// Placeholder — the 3-card carousel arrives in Phase 2. Minimal exit so the shell is navigable.
export function Onboarding() {
  const navigate = useNavigate()
  const complete = useUiStore((s) => s.completeOnboarding)
  return (
    <div className="flex h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
      <h1 className="font-headline text-[26px] font-bold tracking-tight">
        Snap your meal, know the number.
      </h1>
      <button
        className="rounded-field bg-pink-grad px-5 py-3.5 font-headline font-semibold"
        onClick={() => {
          complete()
          navigate('/photo', { replace: true })
        }}
      >
        Get started
      </button>
    </div>
  )
}
