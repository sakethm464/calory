import { useOnline } from '../hooks/useOnline'

export function OfflineBanner() {
  if (useOnline()) return null
  return (
    <div role="status" className="bg-warm/15 px-4 py-2 text-center text-xs font-medium text-warm">
      You're offline. Scanning, history and editing need a connection.
    </div>
  )
}
