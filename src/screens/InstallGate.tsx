import { QRCodeSVG } from 'qrcode.react'
import { useState, useSyncExternalStore } from 'react'
import { Brand, Icon, IconTile, Segmented } from '../components/ui'
import {
  detectPlatform,
  gateVariant,
  hasInstallPrompt,
  onInstallPromptChange,
  promptInstall,
} from '../lib/platform'

type Tab = 'ios' | 'android' | 'desktop'

const TABS = [
  { id: 'ios', label: 'iPhone' },
  { id: 'android', label: 'Android' },
  { id: 'desktop', label: 'Desktop' },
] as const

const APP_URL = 'https://trackcalory.vercel.app'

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
    { title: 'Scan the code with your phone', body: "Point your phone's camera at the QR code on this page." },
    { title: 'Follow the iOS or Android steps', body: 'Calory installs from your phone\'s browser — pick the matching tab.' },
    { title: 'Open Calory from your Home Screen', body: 'The app only runs once installed.' },
  ],
}

function CopyLink() {
  const [copied, setCopied] = useState(false)
  return (
    <button
      className="btn btn-primary w-full"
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
      <div className="screen-pad mx-auto flex min-h-dvh max-w-md flex-col pb-[max(env(safe-area-inset-bottom),24px)]">
        <Brand className="flex min-h-12 items-center justify-center text-lg" />
        <div className="flex flex-1 flex-col justify-center pb-10">
          <IconTile name="download" className="h-14 w-14" />
          <div className="eyebrow mt-6">One quick step</div>
          <h1 className="mt-2 font-headline text-[28px] font-bold leading-[1.2] tracking-tight">
            Open this page in {where} to install
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-text-dim">
            {variant === 'in-app'
              ? `Tap the ⋯ menu → Open in ${where}.`
              : "Chrome and Firefox on iPhone can't add apps to the Home Screen."}
          </p>
        </div>
        <CopyLink />
      </div>
    )
  }

  return (
    <div className="screen-pad mx-auto min-h-dvh max-w-md pb-10 lg:flex lg:max-w-[1040px] lg:flex-col lg:justify-center lg:py-12">
      <div className="items-center gap-20 lg:grid lg:grid-cols-[1fr_300px]">
        <div>
          <Brand className="flex min-h-12 items-center justify-center text-lg lg:justify-start lg:text-2xl" />
          <div className="eyebrow mt-6">Made for your everyday</div>
          <h1 className="mt-2 font-headline text-[32px] font-bold leading-[1.15] tracking-tight lg:text-5xl">
            Calory lives
            <br />
            on your phone
          </h1>
          <p className="mb-6 mt-3 max-w-[480px] text-sm leading-relaxed text-text-dim lg:text-base">
            Snap a meal, get calories in seconds. Calory is a Progressive Web App — no app store, no download, no
            tracking. Install it once and it launches like any other app.
          </p>

          {tab === 'android' && canPrompt && (
            <button className="btn btn-primary mb-5 w-full" onClick={() => void promptInstall()}>
              Install Calory
            </button>
          )}

          <Segmented label="Your device" options={TABS} value={tab} onChange={setTab} />

          <ol className="mt-4 flex flex-col gap-2.5">
            {STEPS[tab].map((s, i) => (
              <li
                key={s.title}
                className={`flex items-start gap-3.5 rounded-card p-4 ${i === 0 ? 'bg-tint' : 'bg-surface shadow-card'}`}
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] font-headline text-[13px] font-semibold ${
                    i === 0 ? 'bg-pink text-white' : 'bg-tint text-pink'
                  }`}
                >
                  {i + 1}
                </span>
                <div>
                  <h2 className="font-headline text-sm font-semibold">{s.title}</h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-text-dim">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>

          {!platform.isMobile && (
            <div className="mt-4 flex items-center gap-5 rounded-card bg-ink p-5 text-white">
              <div className="rounded-[10px] bg-white p-2">
                <QRCodeSVG value={APP_URL} size={92} bgColor="#ffffff" fgColor="#21202a" title="Link to Calory" />
              </div>
              <div>
                <div className="font-headline text-[15px] font-semibold">Faster: scan to install</div>
                <p className="mt-1.5 text-[13px] leading-relaxed text-white/75">
                  Point your phone's camera at the code to open Calory in your mobile browser.
                </p>
              </div>
            </div>
          )}

          <p className="mt-5 text-xs text-text-mute">Already installed? Open Calory from your Home Screen.</p>
        </div>

        <PhonePreview />
      </div>
    </div>
  )
}

/** Decorative desktop-only illustration of the review screen. */
function PhonePreview() {
  return (
    <div aria-hidden className="hidden rounded-[36px] bg-ink p-2.5 shadow-[0_30px_60px_-25px_rgba(33,32,42,0.45)] lg:block">
      <div className="rounded-[27px] bg-bg px-4 pb-6 pt-5">
        <div className="text-center font-headline text-[13px] font-semibold">Review meal</div>
        <div className="mt-4 flex h-36 items-center justify-center rounded-card bg-tint text-pink">
          <Icon name="camera" size={40} />
        </div>
        <div className="mt-2.5 flex items-baseline justify-between rounded-card bg-tint p-3.5">
          <span className="font-headline text-[28px] font-bold leading-none tracking-tight">447</span>
          <span className="text-xs text-pink">kcal</span>
        </div>
        <div className="mt-3">
          {[
            ['Chicken breast', '113 g', '187'],
            ['White rice', '158 g', '205'],
            ['Broccoli', '156 g', '55'],
          ].map(([name, grams, kcal]) => (
            <div key={name} className="flex items-center gap-2.5 border-b border-border-soft py-2.5 text-[13px]">
              <IconTile name="meal" className="h-9 w-9" />
              <div className="flex-1">
                <div className="font-semibold">{name}</div>
                <div className="text-[11px] text-text-mute">{grams}</div>
              </div>
              <span className="font-semibold">{kcal}</span>
            </div>
          ))}
        </div>
        <div className="mt-8 rounded-field bg-pink py-3 text-center font-headline text-[13px] font-semibold text-white">
          Save meal
        </div>
      </div>
    </div>
  )
}
