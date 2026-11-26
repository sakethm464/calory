// Install detection + platform sniffing (docs/frontend.md → Install gate).
// UA sniffing only picks UI, never security.

export function isInstalled(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

/** Dev-only bypass; compiled out of production builds because DEV is false there. */
export function isGateBypassed(): boolean {
  return import.meta.env.DEV && import.meta.env.VITE_SKIP_INSTALL_GATE === 'true'
}

export interface Platform {
  isMobile: boolean
  isIOS: boolean
  isAndroid: boolean
  isSafari: boolean
  isInAppBrowser: boolean
}

export function detectPlatform(ua: string): Platform {
  return {
    isMobile: /Mobi|Android|iPhone|iPad/i.test(ua),
    isIOS: /iPhone|iPad|iPod/i.test(ua),
    isAndroid: /Android/i.test(ua),
    isSafari: /Safari/i.test(ua) && !/Chrome|CriOS|FxiOS/.test(ua),
    isInAppBrowser: /Instagram|FBAN|FBAV|Twitter|TikTok|LinkedInApp/i.test(ua),
  }
}

export type GateVariant = 'desktop' | 'ios-safari' | 'android' | 'ios-other-browser' | 'in-app'

export function gateVariant(p: Platform): GateVariant {
  if (p.isInAppBrowser) return 'in-app'
  if (p.isIOS) return p.isSafari ? 'ios-safari' : 'ios-other-browser'
  if (p.isAndroid) return 'android'
  return 'desktop'
}

// ---- Android install prompt: captured on page load, fired from the gate's button ----
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferredPrompt: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()

export function listenForInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferredPrompt = e as BeforeInstallPromptEvent
    listeners.forEach((l) => l())
  })
}

export const hasInstallPrompt = () => deferredPrompt !== null

export function onInstallPromptChange(cb: () => void) {
  listeners.add(cb)
  return () => void listeners.delete(cb)
}

export async function promptInstall(): Promise<void> {
  if (!deferredPrompt) return
  await deferredPrompt.prompt()
  await deferredPrompt.userChoice
  deferredPrompt = null
  listeners.forEach((l) => l())
}
