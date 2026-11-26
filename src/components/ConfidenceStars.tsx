import { confidenceLabel, confidenceStars } from '../../supabase/functions/_shared/scanSchema'

const STAR =
  'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z'

/** 1–5 star chip + text. Hidden for manual meals (confidence null). */
export function ConfidenceStars({ confidence, model }: { confidence: number | null; model?: string | null }) {
  if (confidence === null) return null
  const stars = confidenceStars(confidence)
  return (
    <div className="mt-1.5 flex items-center gap-2" aria-label={`${stars} of 5 stars confidence`}>
      <div className="flex gap-0.5">
        {[1, 2, 3, 4, 5].map((i) => (
          <svg key={i} viewBox="0 0 24 24" className="h-3 w-3" fill={i <= stars ? '#FBBF24' : 'rgba(255,255,255,0.15)'}>
            <path d={STAR} />
          </svg>
        ))}
      </div>
      <span className="text-[11px] font-medium text-text-mute">
        {confidenceLabel(stars)} confidence{model ? ` · ${model}` : ''}
      </span>
    </div>
  )
}
