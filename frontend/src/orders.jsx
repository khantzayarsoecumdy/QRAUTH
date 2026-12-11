import { useEffect, useRef } from 'react'
import { formatPrice } from './format.js'

export const STATUS = {
  PENDING: { label: 'Placed', badge: 'badge-warning' },
  PREPARING: { label: 'Preparing', badge: 'badge-primary' },
  READY: { label: 'Ready', badge: 'badge-green' },
  COMPLETED: { label: 'Completed', badge: 'badge-gray' },
  CANCELLED: { label: 'Cancelled', badge: 'badge-red' },
}

const STEPS = ['PENDING', 'PREPARING', 'READY', 'COMPLETED']

export const isActive = (status) => status === 'PENDING' || status === 'PREPARING' || status === 'READY'

export function StatusBadge({ status }) {
  const s = STATUS[status] ?? { label: status, badge: 'badge-gray' }
  return <span className={`badge ${s.badge}`}>{s.label}</span>
}

const PAYMENT_STATUS = {
  UNPAID: { label: 'Unpaid', badge: 'badge-gray' },
  AWAITING_CONFIRMATION: { label: 'Payment to verify', badge: 'badge-warning' },
  PAID: { label: 'Paid', badge: 'badge-green' },
}

export function PaymentMethodBadge({ method }) {
  const label = method === 'CASH' ? 'Cash' : method === 'KPAY' ? 'KPay' : method
  return <span className="badge badge-gray">{label}</span>
}

export function PaymentBadge({ status, method }) {
  const payment = method === 'CASH' && status === 'AWAITING_CONFIRMATION'
    ? { label: 'Cash due', badge: 'badge-warning' }
    : PAYMENT_STATUS[status] ?? { label: status, badge: 'badge-gray' }
  return <span className={`badge ${payment.badge}`}>{payment.label}</span>
}

export function OrderProgress({ status }) {
  if (status === 'CANCELLED') return null
  const current = STEPS.indexOf(status)
  return (
    <ol className="progress" aria-label="Order progress">
      {STEPS.map((step, i) => {
        const done = i < current || status === 'COMPLETED'
        return (
          <li key={step} className={done ? 'done' : i === current ? 'current' : ''} aria-current={i === current ? 'step' : undefined}>
            {STATUS[step].label}
          </li>
        )
      })}
    </ol>
  )
}

export function OrderLines({ order }) {
  return (
    <ul className="order-lines">
      {order.lines.map((line, i) => (
        <li key={`${line.menuItemId}-${i}`}>
          <span className="order-line-description"><strong>{line.quantity}×</strong> {line.name}
            {line.selectedOptions?.length > 0 && <small>{line.selectedOptions.map((option) => `${option.name}${Number(option.additionalPrice) > 0 ? ` (+${formatPrice(option.additionalPrice)})` : ''}`).join(' · ')}</small>}
            {line.note && <small>Note: {line.note}</small>}
          </span>
          <span>{formatPrice(line.lineTotal)}</span>
        </li>
      ))}
    </ul>
  )
}

/** Calls `callback` every `intervalMs` while enabled and the tab is visible, and again when the tab becomes visible. */
export function usePolling(callback, intervalMs, enabled = true) {
  const callbackRef = useRef(callback)

  useEffect(() => {
    callbackRef.current = callback
  }, [callback])

  useEffect(() => {
    if (!enabled) return undefined
    const tick = () => {
      if (document.visibilityState === 'visible') callbackRef.current()
    }
    const id = setInterval(tick, intervalMs)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [intervalMs, enabled])
}
