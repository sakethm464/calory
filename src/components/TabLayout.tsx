import { Outlet } from 'react-router-dom'
import { TabBar } from './TabBar'

/** Layout for Photo / History / Settings: content area + bottom tab bar. */
export function TabLayout() {
  return (
    <div className="mx-auto flex h-dvh max-w-md flex-col">
      <main className="flex min-h-0 flex-1 flex-col px-[22px] pt-[max(env(safe-area-inset-top),16px)]">
        <Outlet />
      </main>
      <TabBar />
    </div>
  )
}
