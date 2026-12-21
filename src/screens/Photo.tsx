import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon, TopBar } from '../components/ui'
import { useSession } from '../hooks/data'
import { guideCropInVideo, preprocess, preprocessFile } from '../lib/image/preprocess'
import { DRAFT_MAX_AGE_MS, useScanStore } from '../stores/scanStore'

type CamState = 'starting' | 'live' | 'denied'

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
    <div className="flex min-h-0 flex-1 flex-col overflow-auto bg-ink px-[22px] pb-[max(env(safe-area-inset-bottom),20px)] pt-[max(env(safe-area-inset-top),8px)] text-white">
      <TopBar
        title="Add meal"
        left={
          <button
            aria-label="Close camera"
            className="-ml-3 flex h-11 w-11 items-center justify-center"
            onClick={() => navigate('/history')}
          >
            <Icon name="close" />
          </button>
        }
        right={
          torchOn !== null && (
            <button aria-pressed={torchOn} className="min-h-11" onClick={toggleTorch}>
              Flash {torchOn ? 'on' : 'off'}
            </button>
          )
        }
      />

      {/* The square viewfinder is the crop: what you see is what gets scanned. */}
      <div className="relative mx-auto mt-3 flex aspect-square w-full max-w-[50dvh] shrink-0 items-center justify-center overflow-hidden rounded-[16px] bg-white/8">
        <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full object-cover" />

        {cam === 'denied' ? (
          <div className="relative z-10 flex max-w-xs flex-col items-center gap-4 px-6 text-center">
            <p className="text-sm text-white/80">
              Camera access is off. You can still take a photo with your phone's camera app, or pick one from your
              library.
            </p>
            <button className="btn btn-primary" onClick={() => cameraRef.current?.click()}>
              Take a photo
            </button>
          </div>
        ) : (
          <div ref={guideRef} className="absolute inset-0">
            <Corner className="left-3 top-3 rounded-tl-lg border-b-0 border-r-0" />
            <Corner className="right-3 top-3 rounded-tr-lg border-b-0 border-l-0" />
            <Corner className="bottom-3 left-3 rounded-bl-lg border-r-0 border-t-0" />
            <Corner className="bottom-3 right-3 rounded-br-lg border-l-0 border-t-0" />
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-[10px] bg-ink/80 px-4 py-2 text-xs">
              Fit the whole plate in the frame
            </div>
          </div>
        )}
      </div>

      <p className="mt-3 text-xs text-white/70">A photo is a starting point. You're in control.</p>

      {draft && (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-field bg-cream px-4 py-1 text-xs text-warm">
          <span className="truncate">Unsaved meal{draft.label ? `: ${draft.label}` : ''}</span>
          <span className="flex shrink-0 gap-3 font-semibold">
            <button className="min-h-10" onClick={() => navigate('/result')}>
              Resume
            </button>
            <button className="min-h-10" onClick={() => void discard()}>
              Discard
            </button>
          </span>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 rounded-field bg-tint px-4 py-2 text-center text-xs text-red">
          {error}
        </p>
      )}

      <div className="flex min-h-28 flex-1 items-center justify-center py-4">
        <button
          aria-label="Capture meal"
          onClick={capture}
          disabled={busy || cam !== 'live'}
          className="flex h-[72px] w-[72px] rounded-full border-[3px] border-white p-1 disabled:opacity-50"
        >
          <span className="flex-1 rounded-full bg-white" />
        </button>
      </div>

      <div className="grid shrink-0 grid-cols-2 gap-2.5">
        <button className="btn btn-outline" onClick={() => galleryRef.current?.click()} disabled={busy}>
          Upload
        </button>
        <button className="btn btn-tint" onClick={manual}>
          Enter manually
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
  return <span className={`absolute h-6 w-6 border-[3px] border-white ${className}`} />
}
