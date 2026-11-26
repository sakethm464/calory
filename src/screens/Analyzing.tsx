import { Navigate, useNavigate } from 'react-router-dom'
import { useSession } from '../hooks/data'
import type { ScanError } from '../lib/api'
import { useScanStore } from '../stores/scanStore'

const MESSAGES: Record<ScanError['code'], string> = {
  user_cap: "You've used all of today's scans. Enter this meal manually, or try again tomorrow.",
  ai_quota: 'AI quota exceeded. Try again tomorrow or enter this meal manually.',
  unavailable: 'Service temporarily unavailable. Try again later.',
  unauthorized: 'Your session expired. Sign in again from Settings — your photo is kept here for now.',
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
    <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-7 p-5">
      <div className="relative h-[180px] w-[180px] overflow-hidden rounded-3xl bg-surface shadow-[0_20px_50px_-15px_rgba(0,0,0,0.6)]">
        {thumbUrl && <img src={thumbUrl} alt="Your meal" className="h-full w-full object-cover" />}
        {!failed && (
          <div className="animate-scan-sweep absolute inset-x-0 h-1 bg-pink shadow-[0_0_20px_#ec4899,0_0_40px_#ec4899]" />
        )}
      </div>

      {failed ? (
        <div role="alert" className="flex max-w-xs flex-col items-center gap-5 text-center">
          <div>
            <h2 className="mb-2 font-headline text-[22px] font-bold tracking-tight">Couldn't scan that</h2>
            <p className="text-[13px] leading-relaxed text-text-dim">{MESSAGES[error ?? 'ai_failed']}</p>
          </div>
          <div className="flex flex-wrap justify-center gap-2.5">
            {error !== 'user_cap' && error !== 'ai_quota' && (
              <button className="btn btn-primary" onClick={() => void startScan()}>
                Retry
              </button>
            )}
            <button className="btn btn-outline" onClick={manual}>
              Enter manually
            </button>
            <button className="btn btn-ghost" onClick={leave}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="text-center" role="status">
            <h2 className="mb-2 font-headline text-[22px] font-bold tracking-tight">Reading the plate…</h2>
            <p className="text-[13px] text-text-dim">Estimating calories, labelling the dish</p>
          </div>
          <button className="btn btn-outline mt-5" onClick={leave}>
            Cancel
          </button>
        </>
      )}
    </div>
  )
}
