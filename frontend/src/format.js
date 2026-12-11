export function formatDate(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

// ISO 4217 code used to display prices, e.g. VITE_CURRENCY=MMK. Display only: prices are plain numbers.
const CURRENCY = import.meta.env.VITE_CURRENCY || 'USD'

const moneyFormat = (() => {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: CURRENCY })
  } catch {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' })
  }
})()

export function formatPrice(value) {
  return moneyFormat.format(Number(value) || 0)
}

export function timeAgo(iso) {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  return formatDate(iso)
}

export function initials(name) {
  return (name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')
}
