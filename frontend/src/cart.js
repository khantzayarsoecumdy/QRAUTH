import { useCallback, useEffect, useState } from 'react'

export const MAX_QTY = 50

const storageKey = (userId) => `qrfood.cart.${userId}`

function readCart(userId) {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey(userId)) || '{}')
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return Object.fromEntries(
      Object.entries(parsed)
        .filter(([, qty]) => Number.isInteger(qty) && qty > 0)
        .map(([id, qty]) => [id, Math.min(qty, MAX_QTY)]),
    )
  } catch {
    return {}
  }
}

/**
 * The signed-in user's cart: `{ [menuItemId]: quantity }`. Kept in localStorage per user so it
 * survives a page refresh. Prices are never stored here; the server prices every order.
 */
export function useCart(userId) {
  const [lines, setLines] = useState(() => readCart(userId))

  useEffect(() => {
    try {
      localStorage.setItem(storageKey(userId), JSON.stringify(lines))
    } catch {
      // Storage unavailable (private mode, quota): the cart still works for this visit.
    }
  }, [userId, lines])

  const setQty = useCallback((id, qty) => {
    setLines((prev) => {
      const next = { ...prev }
      if (qty > 0) next[id] = Math.min(qty, MAX_QTY)
      else delete next[id]
      return next
    })
  }, [])

  const add = useCallback((id) => {
    setLines((prev) => ({ ...prev, [id]: Math.min((prev[id] || 0) + 1, MAX_QTY) }))
  }, [])

  // Also clears storage right away: after placing an order the page navigates away, and the
  // effect above might not get to save the emptied cart before this component unmounts.
  const clear = useCallback(() => {
    setLines({})
    try {
      localStorage.removeItem(storageKey(userId))
    } catch {
      // ignore
    }
  }, [userId])

  /** Drops entries whose id fails `keep(id)`, e.g. items deleted from the menu. */
  const retain = useCallback((keep) => {
    setLines((prev) => {
      const ids = Object.keys(prev).filter((id) => keep(Number(id)))
      if (ids.length === Object.keys(prev).length) return prev
      return Object.fromEntries(ids.map((id) => [id, prev[id]]))
    })
  }, [])

  return { lines, setQty, add, clear, retain }
}
