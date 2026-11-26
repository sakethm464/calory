import { QRCodeSVG } from 'qrcode.react'
import { useState, useSyncExternalStore } from 'react'
import {
  detectPlatform,
  gateVariant,
  hasInstallPrompt,
  onInstallPromptChange,
  promptInstall,
} from '../lib/platform'

type Tab = 'ios' | 'android' | 'desktop'

const APP_URL = import.meta.env.VITE_APP_URL || 'https://calory.app'

const STEPS: Record<Tab, { title: string; body: string }[]> = {
  ios: [
    { title: 'Open Calory in Safari', body: "Chrome and other browsers won't let you add to the Home Screen on iOS — use Safari." },
    { title: 'Tap the Share button', body: 'The square-with-an-arrow icon at the bottom of the screen.' },
    { title: 'Choose Add to Home Screen', body: "Scroll the sheet if you don't see it right away. Tap Add in the top right." },
    {
      title: 'Open Calory from your Home Screen',
      body: "It launches full-screen, no browser chrome. Allow camera access on the first scan and you're set.",
    },
  ],
  android: [
    { title: 'Open Calory in Chrome', body: 'Other browsers may not offer installation.' },
    { title: 'Tap Install', body: 'Use the button above, or the ⋮ menu → Install app / Add to Home screen.' },
    { title: 'Open Calory from your Home Screen', body: 'Allow camera access on the first scan and you\'re set.' },
  ],
  desktop: [
    { title: 'Scan the code with your phone', body: "Point your phone's camera at the QR code below." },
    { title: 'Follow the iOS or Android steps', body: 'Calory installs from your phone\'s browser — pick the matching tab.' },
    { title: 'Open Calory from your Home Screen', body: 'The app only runs once installed.' },
  ],
}

function Brand({ size }: { size: string }) {
  return (
    <div className={`font-headline font-bold tracking-tight ${size}`}>
      <span className="text-pink">Cal</span>ory
    </div>
  )
}

function CopyLink() {
  const [copied, setCopied] = useState(false)
  return (
    <button
      className="btn btn-outline"
      onClick={async () => {
        await navigator.clipboard?.writeText(window.location.href).catch(() => undefined)
        setCopied(true)
      }}
    >
      {copied ? 'Link copied' : 'Copy link'}
    </button>
  )
}

export function InstallGate() {
  const platform = detectPlatform(navigator.userAgent)
  const variant = gateVariant(platform)
  const [tab, setTab] = useState<Tab>(variant === 'android' ? 'android' : variant === 'desktop' ? 'desktop' : 'ios')
  const canPrompt = useSyncExternalStore(onInstallPromptChange, hasInstallPrompt, () => false)

  // Browsers that can't install: say so instead of showing a broken flow (failure #10).
  if (variant === 'in-app' || variant === 'ios-other-browser') {
    const where = variant === 'in-app' ? 'Safari or Chrome' : 'Safari'
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-5 px-8 text-center">
        <Brand size="text-5xl" />
        <h1 className="font-headline text-2xl font-bold tracking-tight">Open this page in {where} to install</h1>
        <p className="max-w-xs text-sm leading-relaxed text-text-dim">
          {variant === 'in-app'
            ? `Tap the ⋯ menu → Open in ${where}.`
            : "Chrome and Firefox on iPhone can't add apps to the Home Screen."}
        </p>
        <CopyLink />
      </div>
    )
  }

  return (
    <div className="relative min-h-dvh overflow-hidden px-6 py-10 lg:px-[72px] lg:py-14">
      <div className="relative z-10 mx-auto grid max-w-[1100px] items-center gap-12 lg:grid-cols-[1fr_320px] lg:gap-[72px]">
        <div>
          <Brand size="mb-9 text-[32px]" />
          <h1 className="mb-5 font-headline text-[40px] font-extrabold leading-[1.05] tracking-[-0.03em] lg:text-[54px]">
            Calory lives
            <br />
            on your <span className="text-calorie-grad !bg-none text-pink">phone.</span>
          </h1>
          <p className="mb-9 max-w-[520px] text-[17px] leading-relaxed text-text-dim">
            Snap a meal, get calories in seconds. Calory is a Progressive Web App — no app store, no download, no
            tracking. Install it once and it launches like any other app.
          </p>

          <div className="mb-7 inline-flex rounded-xl border border-border bg-surface p-1" role="tablist">
            {(
              [
                ['ios', 'iOS · Safari'],
                ['android', 'Android · Chrome'],
                ['desktop', 'Desktop'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={`rounded-[9px] px-4 py-2 font-headline text-[13px] font-semibold ${
                  tab === id ? 'bg-pink-grad text-white shadow-[0_4px_14px_-4px_rgba(236,72,153,0.5)]' : 'text-text-dim'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === 'android' && canPrompt && (
            <button className="btn btn-primary mb-5 w-full sm:w-auto" onClick={() => void promptInstall()}>
              Install Calory
            </button>
          )}

          <ol className="flex flex-col gap-[18px]">
            {STEPS[tab].map((s, i) => (
              <li key={s.title} className="flex items-start gap-[18px] rounded-2xl border border-border bg-surface px-5 py-[18px]">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-pink-grad font-headline text-sm font-bold">
                  {i + 1}
                </span>
                <div>
                  <h2 className="mb-1 mt-1 font-headline text-[15px] font-semibold">{s.title}</h2>
                  <p className="text-[13px] leading-relaxed text-text-dim">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>

          {!platform.isMobile && (
            <div className="mt-8 flex items-center gap-5 rounded-2xl border border-pink/25 bg-pink/10 px-6 py-5">
              <div className="rounded-xl bg-white p-2">
                <QRCodeSVG value={APP_URL} size={86} bgColor="#ffffff" fgColor="#130720" />
              </div>
              <div>
                <div className="mb-1 font-headline text-base font-bold">Faster: scan to install</div>
                <div className="text-[13px] leading-normal text-text-dim">
                  Point your phone's camera at the code — opens Calory in your mobile browser.
                </div>
              </div>
            </div>
          )}

          <p className="mt-6 text-xs text-text-mute">Already installed? Open Calory from your Home Screen.</p>
        </div>

        <div className="relative hidden justify-center lg:flex">
          <div className="relative h-[580px] w-[280px] rounded-[42px] bg-[#0a0410] p-2.5 shadow-[0_30px_80px_-20px_rgba(236,72,153,0.4)]">
            <div className="absolute left-1/2 top-[18px] z-10 h-[26px] w-[90px] -translate-x-1/2 rounded-2xl bg-black" />
            <div className="absolute -right-2.5 top-10 z-20 rotate-[8deg] rounded-full bg-white px-3 py-1.5 font-headline text-[11px] font-bold text-bg">
              Install on this ↓
            </div>
            <div className="flex h-full w-full flex-col items-center justify-center rounded-[36px] bg-[radial-gradient(circle_at_50%_30%,rgba(236,72,153,0.3),transparent_60%)] bg-bg px-6">
              <Brand size="text-[56px]" />
              <div className="mt-2.5 text-sm text-text-dim">it's meals… with insight</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
