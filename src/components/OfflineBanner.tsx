import { useOnline } from '../hooks/useOnline'

export function OfflineBanner() {
  if (useOnline()) return null
  return (
    <div role="status" className="bg-cream px-4 pb-2 pt-[max(env(safe-area-inset-top),8px)] text-center text-xs font-medium text-warm">
      You're offline. Scanning, history and editing need a connection.
    </div>
  )
}
