import { MAX_QTY } from '../cart.js'

/** − qty + control. Going below 1 calls onChange(0), which removes the item. */
export default function Stepper({ value, onChange, label }) {
  return (
    <div className="stepper">
      <button type="button" aria-label={`Remove one ${label}`} onClick={() => onChange(value - 1)}>−</button>
      <span aria-live="polite">{value}</span>
      <button type="button" aria-label={`Add one ${label}`} onClick={() => onChange(value + 1)} disabled={value >= MAX_QTY}>+</button>
    </div>
  )
}
