// Install detection (docs/frontend.md → Install gate). UA sniffing only picks UI, never security.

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
