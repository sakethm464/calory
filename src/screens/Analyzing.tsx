import { Navigate, useNavigate } from 'react-router-dom'
import { TopBar } from '../components/ui'
import { useSession } from '../hooks/data'
import type { ScanError } from '../lib/api'
import { useScanStore } from '../stores/scanStore'

const MESSAGES: Record<ScanError['code'], string> = {
  user_cap: "You've used all of today's scans. Enter this meal manually, or try again tomorrow.",
  ai_quota: 'AI quota exceeded. Try again tomorrow or enter this meal manually.',
  unavailable: 'Service temporarily unavailable. Try again later.',
  unauthorized: 'Your session expired. Restart the app to sign in again.',
  network: "Can't reach the server. Check your connection.",
  too_large: 'That photo is too large to scan.',
  bad_request: "Couldn't send that photo.",
  invalid_response: "The AI's answer didn't look right.",
  ai_failed: "Couldn't read that plate.",
}

export function Analyzing() {
  const navigate = useNavigate()
  const { blob, thumbUrl, status, error, startScan, startManual, discard } = useScanStore()
  const userId = useSession().data?.userId

  if (!blob) return <Navigate to="/photo" replace />
  if (status === 'done') return <Navigate to="/result" replace />

  const leave = () => {
    void discard() // aborts the scan and deletes the uploaded photo
    navigate('/photo', { replace: true })
  }
  const manual = () => {
    if (userId) startManual(userId)
    navigate('/result', { replace: true })
  }

  const failed = status === 'error'
  return (
    <div className="screen-pad mx-auto flex min-h-dvh max-w-md flex-col pb-[max(env(safe-area-inset-bottom),24px)]">
      <TopBar title={failed ? 'Scan failed' : 'Scanning meal'} />
      <div className={`relative mx-auto mt-3 aspect-square w-full shrink-0 ${failed ? 'max-w-[36dvh]' : 'max-w-[50dvh]'} overflow-hidden rounded-[16px] bg-tint`}>
        {thumbUrl && <img src={thumbUrl} alt="Your meal" className="h-full w-full object-cover" />}
        {!failed && <div className="animate-scan-sweep absolute inset-x-0 h-[3px] bg-white shadow-[0_0_16px_#fff]" />}
      </div>

      {failed ? (
        <div role="alert" className="flex flex-1 flex-col pt-6">
          <h1 className="mb-2 font-headline text-2xl font-bold tracking-tight">Couldn't scan that</h1>
          <p className="mb-6 text-sm leading-relaxed text-text-dim">{MESSAGES[error ?? 'ai_failed']}</p>
          <div className="mt-auto flex flex-col gap-2.5">
            {error !== 'user_cap' && error !== 'ai_quota' && (
              <button className="btn btn-primary" onClick={() => void startScan()}>
                Retry
              </button>
            )}
            <button className="btn btn-tint" onClick={manual}>
              Enter manually
            </button>
            <button className="btn btn-ghost" onClick={leave}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col pt-6">
          <div role="status">
            <div className="eyebrow">Photo estimate</div>
            <h1 className="mb-2 mt-2 font-headline text-2xl font-bold tracking-tight">Reading the plate…</h1>
            <p className="text-sm text-text-dim">Estimating calories, labelling the dish</p>
          </div>
          <div className="mt-6 h-1 overflow-hidden rounded-full bg-tint" aria-hidden>
            <div className="animate-load-slide h-full w-2/5 rounded-full bg-pink" />
          </div>
          <button className="btn btn-tint mt-auto w-full" onClick={leave}>
            Cancel
          </button>
        </div>
      )}
    </div>
  )
}
