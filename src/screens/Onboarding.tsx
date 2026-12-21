import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BackButton, Icon, TopBar } from '../components/ui'
import { useUiStore } from '../stores/uiStore'

const CARDS = [
  {
    eyebrow: 'Snap and go',
    title: 'Snap your meal,\nknow the number.',
    body: "Point your camera at any plate. We'll estimate calories, label the dish, and save it to your history — all in about 10 seconds.",
    icon: 'camera' as const,
  },
  {
    eyebrow: 'You are in control',
    title: 'Every number\nis yours to fix.',
    body: 'AI estimates are a starting point. Tap any calorie, macro, or ingredient to correct it — no matter how confident the stars look.',
    icon: 'edit' as const,
  },
  {
    eyebrow: 'Yours to keep',
    title: 'Private by default,\nsynced to your account.',
    body: 'Your meals are tied to your account, so they follow you across devices. Calorie numbers are estimates, not medical advice.',
    icon: 'lock' as const,
  },
]

export function Onboarding() {
  const navigate = useNavigate()
  const complete = useUiStore((s) => s.completeOnboarding)
  const [i, setI] = useState(0)
  const card = CARDS[i]
  const last = i === CARDS.length - 1

  const finish = () => {
    complete()
    navigate('/photo', { replace: true })
  }

  return (
    <div className="screen-pad mx-auto flex h-dvh max-w-md flex-col pb-[max(env(safe-area-inset-bottom),24px)]">
      <TopBar
        title={`Step ${i + 1} of ${CARDS.length}`}
        left={i > 0 && <BackButton onClick={() => setI(i - 1)} />}
        right={
          <button className="min-h-11 text-text-dim" onClick={finish}>
            Skip
          </button>
        }
      />
      <div className="mt-3 h-[3px] shrink-0 rounded-full bg-border" aria-hidden>
        <div
          className="h-full rounded-full bg-pink transition-[width] duration-300"
          style={{ width: `${((i + 1) / CARDS.length) * 100}%` }}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-auto pb-6 pt-6">
        <div className="mb-7 flex h-[34dvh] max-h-64 items-center justify-center rounded-[20px] bg-tint text-pink">
          <span className="flex h-24 w-24 items-center justify-center rounded-[24px] bg-surface shadow-card">
            <Icon name={card.icon} size={42} />
          </span>
        </div>
        <div className="eyebrow">{card.eyebrow}</div>
        <h1 className="mt-2 whitespace-pre-line font-headline text-[28px] font-bold leading-[1.2] tracking-tight">
          {card.title}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-text-dim">{card.body}</p>
      </div>

      <button className="btn btn-primary w-full shrink-0" onClick={last ? finish : () => setI(i + 1)}>
        {last ? 'Get started' : 'Next'}
      </button>
    </div>
  )
}
