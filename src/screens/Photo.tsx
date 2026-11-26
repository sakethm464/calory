import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSession } from '../hooks/data'
import { guideCropInVideo, preprocess, preprocessFile } from '../lib/image/preprocess'
import { DRAFT_MAX_AGE_MS, useScanStore } from '../stores/scanStore'

type CamState = 'starting' | 'live' | 'denied'

const iconProps = { fill: 'none', stroke: 'currentColor', strokeWidth: 2 } as const

export function Photo() {
  const navigate = useNavigate()
  const videoRef = useRef<HTMLVideoElement>(null)
  const guideRef = useRef<HTMLDivElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const [cam, setCam] = useState<CamState>('starting')
  const [torchOn, setTorchOn] = useState<boolean | null>(null) // null = unsupported
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const setPhoto = useScanStore((s) => s.setPhoto)
  const startScan = useScanStore((s) => s.startScan)
  const startManual = useScanStore((s) => s.startManual)
  const discard = useScanStore((s) => s.discard)
  const draft = useScanStore((s) => s.draft)
  const storedMealId = useScanStore((s) => s.mealId)
  const storedUserId = useScanStore((s) => s.userId)
  const startedAt = useScanStore((s) => s.startedAt)
  const inMemoryBlob = useScanStore((s) => s.blob)
  const userId = useSession().data?.userId

  // Housekeeping for an unsaved meal left over from earlier: drop it if it belongs to another user,
  // is stale, or never got as far as a draft (nothing to resume).
  useEffect(() => {
    if (!storedMealId || !userId || inMemoryBlob) return
    const stale = startedAt !== null && Date.now() - startedAt > DRAFT_MAX_AGE_MS
    if (storedUserId !== userId || stale || !draft) void discard()
  }, [storedMealId, storedUserId, startedAt, inMemoryBlob, userId, draft, discard])

  // Live camera. Permission is requested on first entry here (Q20); denial → file-input fallback.
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        })
        if (cancelled) return stream.getTracks().forEach((t) => t.stop())
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play().catch(() => undefined)
        }
        const caps = stream.getVideoTracks()[0]?.getCapabilities?.() as { torch?: boolean } | undefined
        setTorchOn(caps?.torch ? false : null)
        setCam('live')
      } catch {
        if (!cancelled) setCam('denied')
      }
    })()
    return () => {
      cancelled = true
      streamRef.current?.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
  }, [])

  const submit = useCallback(
    async (make: () => Promise<Blob>) => {
      setBusy(true)
      setError(null)
      try {
        if (!userId) throw new Error('no session')
        setPhoto(await make(), userId)
        void startScan()
        navigate('/analyzing')
      } catch {
        setError("Couldn't process that photo. Try again.")
      } finally {
        setBusy(false)
      }
    },
    [navigate, setPhoto, startScan, userId],
  )

  const capture = () => {
    const video = videoRef.current
    const guide = guideRef.current
    if (!video || !guide || !video.videoWidth) return
    void submit(() =>
      preprocess(
        video,
        video.videoWidth,
        video.videoHeight,
        guideCropInVideo(
          { w: video.videoWidth, h: video.videoHeight },
          { w: video.clientWidth, h: video.clientHeight },
          guide.offsetWidth,
        ),
      ),
    )
  }

  const onFile = (file: File | undefined) => {
    if (file) void submit(() => preprocessFile(file))
  }

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0]
    if (!track || torchOn === null) return
    try {
      await track.applyConstraints({ advanced: [{ torch: !torchOn } as MediaTrackConstraintSet] })
      setTorchOn(!torchOn)
    } catch {
      setTorchOn(null)
    }
  }

  const manual = () => {
    if (!userId) return
    startManual(userId)
    navigate('/result')
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[#0a0410] pt-[max(env(safe-area-inset-top),8px)]">
      <div className="flex items-center justify-between px-5 py-3 font-headline font-semibold">
        {torchOn !== null ? (
          <button
            aria-label={torchOn ? 'Turn flash off' : 'Turn flash on'}
            onClick={toggleTorch}
            className={`flex h-9 w-9 items-center justify-center rounded-full ${torchOn ? 'bg-warm text-bg' : 'bg-white/10'}`}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" {...iconProps}>
              <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
            </svg>
          </button>
        ) : (
          <span className="h-9 w-9" />
        )}
        <div className="text-sm">Capture</div>
        <span className="h-9 w-9" />
      </div>

      <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-[linear-gradient(135deg,#2a0a1a_0%,#140420_60%,#0a0410_100%)]">
        <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full object-cover" />

        {cam === 'denied' ? (
          <div className="relative z-10 flex max-w-xs flex-col items-center gap-4 px-6 text-center">
            <p className="text-sm text-text-dim">
              Camera access is off. You can still take a photo with your phone's camera app, or pick one from your
              library.
            </p>
            <button className="btn btn-primary" onClick={() => cameraRef.current?.click()}>
              Take a photo
            </button>
          </div>
        ) : (
          <>
            <div className="absolute left-1/2 top-6 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/55 px-3.5 py-2 text-xs font-medium backdrop-blur-md">
              Line up your plate inside the frame
            </div>
            <div
              ref={guideRef}
              className="relative z-10 aspect-square w-[80%] max-w-[320px] rounded-[18px] border-2 border-dashed border-white/40"
            >
              <Corner className="-left-0.5 -top-0.5 rounded-tl-md border-b-0 border-r-0" />
              <Corner className="-right-0.5 -top-0.5 rounded-tr-md border-b-0 border-l-0" />
              <Corner className="-bottom-0.5 -left-0.5 rounded-bl-md border-r-0 border-t-0" />
              <Corner className="-bottom-0.5 -right-0.5 rounded-br-md border-l-0 border-t-0" />
            </div>
          </>
        )}
      </div>

      {draft && (
        <div className="flex items-center justify-between gap-3 bg-warm/10 px-4 py-2.5 text-xs text-warm">
          <span className="truncate">Unsaved meal{draft.label ? `: ${draft.label}` : ''}</span>
          <span className="flex shrink-0 gap-3 font-semibold">
            <button onClick={() => navigate('/result')}>Resume</button>
            <button onClick={() => void discard()}>Discard</button>
          </span>
        </div>
      )}

      {error && <p className="bg-red/10 px-4 py-2 text-center text-xs text-red">{error}</p>}

      <div className="flex items-center justify-around py-5">
        <button
          aria-label="Choose from library"
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10"
          onClick={() => galleryRef.current?.click()}
          disabled={busy}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" {...iconProps}>
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path d="M21 15l-5-5L5 21" />
          </svg>
        </button>
        <button
          aria-label="Capture meal"
          onClick={capture}
          disabled={busy || cam !== 'live'}
          className="flex h-[68px] w-[68px] rounded-full bg-white p-1 shadow-[0_0_0_4px_rgba(255,255,255,0.15)] disabled:opacity-50"
        >
          <span className="flex-1 rounded-full bg-pink-grad" />
        </button>
        <button
          aria-label="Enter meal manually"
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10"
          onClick={manual}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" {...iconProps}>
            <path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" />
          </svg>
        </button>
      </div>

      {/* Gallery picker, and camera-app fallback when getUserMedia is unavailable (failure #9). */}
      <input ref={galleryRef} type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => onFile(e.target.files?.[0])}
      />
    </div>
  )
}

function Corner({ className }: { className: string }) {
  return <span className={`absolute h-[22px] w-[22px] border-[3px] border-pink ${className}`} />
}
