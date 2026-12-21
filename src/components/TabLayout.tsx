import { Outlet, useLocation } from 'react-router-dom'
import { useUiStore } from '../stores/uiStore'
import { DisclaimerSheet } from './DisclaimerSheet'
import { OfflineBanner } from './OfflineBanner'
import { TabBar } from './TabBar'

/** Layout for Photo / History / Settings. The camera is full-screen, so it hides the tab bar. */
export function TabLayout() {
  const acknowledged = useUiStore((s) => s.disclaimerAcknowledged)
  const onCamera = useLocation().pathname === '/photo'
  return (
    <div className="mx-auto flex h-dvh max-w-md flex-col">
      <OfflineBanner />
      <main className="flex min-h-0 flex-1 flex-col">
        <Outlet />
      </main>
      {!onCamera && <TabBar />}
      {!acknowledged && <DisclaimerSheet />}
    </div>
  )
}
