import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AuthSheet } from '../components/AuthSheet'
import { useSession } from '../hooks/data'
import { useUiStore } from '../stores/uiStore'

const icon = { fill: 'none', stroke: '#fff', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

const CARDS = [
  {
    title: 'Snap your meal,\nknow the number.',
    body: "Point your camera at any plate. We'll estimate calories, label the dish, and save it to your history — all in about 10 seconds.",
    icon: (
      <svg width="38" height="38" viewBox="0 0 24 24" {...icon}>
        <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
        <circle cx="12" cy="13" r="4" />
      </svg>
    ),
  },
  {
    title: 'Every number\nis yours to fix.',
    body: 'AI estimates are a starting point. Tap any calorie, macro, or ingredient to correct it — no matter how confident the stars look.',
    icon: (
      <svg width="38" height="38" viewBox="0 0 24 24" {...icon}>
        <path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" />
      </svg>
    ),
  },
  {
    title: 'Private by default,\nsynced if you want.',
    body: "You're set up as a guest right now. Create an account any time to keep your meals across devices. Calorie numbers are estimates, not medical advice.",
    icon: (
      <svg width="38" height="38" viewBox="0 0 24 24" {...icon}>
        <rect x="3" y="11" width="18" height="11" rx="2" />
        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
      </svg>
    ),
  },
]

export function Onboarding() {
  const navigate = useNavigate()
  const complete = useUiStore((s) => s.completeOnboarding)
  const session = useSession().data
  const [i, setI] = useState(0)
  const [auth, setAuth] = useState(false)
  const card = CARDS[i]
  const last = i === CARDS.length - 1

  const finish = () => {
    complete()
    navigate('/photo', { replace: true })
  }

  return (
    <div className="mx-auto flex h-dvh max-w-md flex-col justify-between px-8 pb-10 pt-[max(env(safe-area-inset-top),20px)]">
      <button className="self-end font-headline text-sm font-semibold text-text-mute" onClick={finish}>
        Skip
      </button>

      <div className="flex flex-col items-center gap-7 text-center">
        <div className="flex h-[140px] w-[140px] items-center justify-center rounded-[40px] border border-pink/30 bg-gradient-to-br from-pink/25 to-pink-2/15">
          <div className="flex h-[86px] w-[86px] items-center justify-center rounded-3xl bg-pink-grad shadow-[0_12px_30px_-8px_rgba(236,72,153,0.5)]">
            {card.icon}
          </div>
        </div>
        <div>
          <h1 className="m-0 whitespace-pre-line font-headline text-[26px] font-bold leading-[1.15] tracking-tight">
            {card.title}
          </h1>
          <p className="mx-5 mt-3.5 text-sm leading-[1.55] text-text-dim">{card.body}</p>
        </div>
        <div className="flex gap-2" aria-hidden>
          {CARDS.map((_, d) => (
            <span key={d} className={`h-[7px] rounded ${d === i ? 'w-[22px] bg-pink' : 'w-[7px] rounded-full bg-white/20'}`} />
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <button className="btn btn-primary w-full" onClick={last ? finish : () => setI(i + 1)}>
          {last ? 'Get started' : 'Next'}
        </button>
        <button className="btn btn-ghost w-full" onClick={() => setAuth(true)}>
          I already have an account
        </button>
      </div>

      {auth && (
        <AuthSheet
          initialMode="signin"
          anonymous={session?.isAnonymous ?? false}
          onClose={() => setAuth(false)}
          onDone={() => {
            setAuth(false)
            finish()
          }}
        />
      )}
    </div>
  )
}
