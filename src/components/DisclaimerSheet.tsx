import { useUiStore } from '../stores/uiStore'
import { Sheet } from './Sheet'

/** First-run notice (docs/backend.md → Content-safety disclaimer). */
export function DisclaimerSheet() {
  const ack = useUiStore((s) => s.acknowledgeDisclaimer)
  return (
    <Sheet title="Just so you know">
      <p className="mb-5 text-sm leading-relaxed text-text-dim">
        Calorie and macro numbers are AI estimates, not medical advice. Every field is editable, so fix anything that
        looks off.
      </p>
      <button className="btn btn-primary w-full" onClick={ack}>
        Got it
      </button>
    </Sheet>
  )
}
