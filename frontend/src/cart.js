import { useCallback, useEffect, useState } from 'react'

export const MAX_QTY = 50

const storageKey = (userId) => `qrfood.cart.${userId}`
const lineKey = (menuItemId, selectedOptionIds, note) => JSON.stringify([
  menuItemId,
  [...selectedOptionIds].sort((a, b) => a - b),
  note.trim(),
])

function readCart(userId) {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey(userId)) || '[]')
    if (Array.isArray(parsed)) {
      return parsed.filter((line) => Number.isInteger(line.menuItemId) && Number.isInteger(line.qty) && line.qty > 0)
        .map((line) => {
          const selectedOptionIds = Array.isArray(line.selectedOptionIds) ? line.selectedOptionIds.filter(Number.isInteger) : []
          const note = typeof line.note === 'string' ? line.note : ''
          return { ...line, selectedOptionIds, note, key: lineKey(line.menuItemId, selectedOptionIds, note), qty: Math.min(line.qty, MAX_QTY) }
        })
    }
    // Upgrade the original `{ [menuItemId]: quantity }` basket without losing it.
    if (parsed && typeof parsed === 'object') {
      return Object.entries(parsed).filter(([id, qty]) => /^\d+$/.test(id) && Number.isInteger(qty) && qty > 0)
        .map(([id, qty]) => {
          const menuItemId = Number(id)
          const selectedOptionIds = []
          const note = ''
          return { key: lineKey(menuItemId, selectedOptionIds, note), menuItemId, selectedOptionIds, note, qty: Math.min(qty, MAX_QTY) }
        })
    }
    return []
  } catch {
    return []
  }
}

export function useCart(userId) {
  const [lines, setLines] = useState(() => readCart(userId))

  useEffect(() => {
    try { localStorage.setItem(storageKey(userId), JSON.stringify(lines)) } catch { /* Storage can be unavailable. */ }
    window.dispatchEvent(new Event('qrfood-cart-change'))
  }, [userId, lines])

  const setQty = useCallback((key, qty) => {
    setLines((current) => qty > 0
      ? current.map((line) => line.key === key ? { ...line, qty: Math.min(qty, MAX_QTY) } : line)
      : current.filter((line) => line.key !== key))
  }, [])

  const addConfiguration = useCallback((menuItemId, selectedOptionIds = [], note = '', quantity = 1) => {
    const normalized = [...selectedOptionIds].sort((a, b) => a - b)
    const cleanNote = note.trim()
    const key = lineKey(menuItemId, normalized, cleanNote)
    setLines((current) => {
      const existing = current.find((line) => line.key === key)
      if (existing) return current.map((line) => line.key === key
        ? { ...line, qty: Math.min(line.qty + quantity, MAX_QTY) } : line)
      return [...current, { key, menuItemId, selectedOptionIds: normalized, note: cleanNote, qty: Math.min(quantity, MAX_QTY) }]
    })
  }, [])

  const clear = useCallback(() => {
    setLines([])
    try { localStorage.removeItem(storageKey(userId)) } catch { /* ignore */ }
    window.dispatchEvent(new Event('qrfood-cart-change'))
  }, [userId])

  const retain = useCallback((keep) => {
    setLines((current) => current.filter((line) => keep(line.menuItemId)))
  }, [])

  return { lines, setQty, addConfiguration, clear, retain }
}

export function useCartCount(userId) {
  const [count, setCount] = useState(() => readCart(userId).reduce((total, line) => total + line.qty, 0))
  useEffect(() => {
    const updateCount = () => setCount(readCart(userId).reduce((total, line) => total + line.qty, 0))
    window.addEventListener('qrfood-cart-change', updateCount)
    window.addEventListener('storage', updateCount)
    updateCount()
    return () => {
      window.removeEventListener('qrfood-cart-change', updateCount)
      window.removeEventListener('storage', updateCount)
    }
  }, [userId])
  return count
}
