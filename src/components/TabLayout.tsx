import { Outlet } from 'react-router-dom'
import { useUiStore } from '../stores/uiStore'
import { DisclaimerSheet } from './DisclaimerSheet'
import { OfflineBanner } from './OfflineBanner'
import { TabBar } from './TabBar'

/** Layout for Photo / History / Settings: content area + bottom tab bar. */
export function TabLayout() {
  const acknowledged = useUiStore((s) => s.disclaimerAcknowledged)
  return (
    <div className="mx-auto flex h-dvh max-w-md flex-col">
      <OfflineBanner />
      <main className="flex min-h-0 flex-1 flex-col">
        <Outlet />
      </main>
      <TabBar />
      {!acknowledged && <DisclaimerSheet />}
    </div>
  )
}
