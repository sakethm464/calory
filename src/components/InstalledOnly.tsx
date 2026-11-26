import type { ReactNode } from 'react'
import { isGateBypassed, isInstalled } from '../lib/platform'
import { InstallGate } from '../screens/InstallGate'

/** Renders the install gate instead of the app unless running as an installed PWA. */
export function InstalledOnly({ children }: { children: ReactNode }) {
  if (isGateBypassed() || isInstalled()) return <>{children}</>
  return <InstallGate />
}
