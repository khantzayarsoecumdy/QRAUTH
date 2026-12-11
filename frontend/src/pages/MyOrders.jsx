import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { api, assetUrl } from '../api.js'
import { useAuth } from '../auth.jsx'
import { useCart } from '../cart.js'
import { formatDate, formatPrice } from '../format.js'
import { isActive, OrderLines, OrderProgress, PaymentBadge, PaymentMethodBadge, StatusBadge, usePolling } from '../orders.jsx'
import ConfirmationCard from '../components/ConfirmationCard.jsx'
import Stepper from '../components/Stepper.jsx'
import { downloadOrderReceipt } from '../receipts.js'

const POLL_MS = 10_000

export default function MyOrders() {
  const { user } = useAuth()
  const cart = useCart(user.id)
  const location = useLocation()
  const [placedOrder, setPlacedOrder] = useState(null)
  const placedOrderId = placedOrder?.id ?? location.state?.placedOrderId
  const [orders, setOrders] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [cartMenu, setCartMenu] = useState(null)
  const [cartMenuError, setCartMenuError] = useState('')
  const [checkoutError, setCheckoutError] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('')
  const [note, setNote] = useState('')
  const [placing, setPlacing] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [actionError, setActionError] = useState('')
  const [paymentQr, setPaymentQr] = useState(null)
  const [paymentQrError, setPaymentQrError] = useState('')
  const [paymentConfirmations, setPaymentConfirmations] = useState([])
  const [ratingOrder, setRatingOrder] = useState(null)
  const [ratingQueue, setRatingQueue] = useState([])
  const [ratingValue, setRatingValue] = useState(0)
  const [ratingFeedback, setRatingFeedback] = useState('')
  const [pickupThanks, setPickupThanks] = useState(null)
  const [confirmation, setConfirmation] = useState(null)
  const audioContext = useRef(null)
  const ratingPromptDialog = useRef(null)
  const pickupDialog = useRef(null)
  const previousPaymentStatuses = useRef(null)
  const seenPaymentIds = useRef(new Set())
  const seenRatingRequestIds = useRef(new Set())
  const [audioEnabled, setAudioEnabled] = useState(false)

  useEffect(() => {
    const enableAudio = () => {
      if (audioContext.current) return
      const AudioContextClass = window.AudioContext || window.webkitAudioContext
      if (!AudioContextClass) return
      audioContext.current = new AudioContextClass()
      audioContext.current.resume().then(() => setAudioEnabled(true)).catch(() => {})
    }

    window.addEventListener('pointerdown', enableAudio, { once: true })
    window.addEventListener('keydown', enableAudio, { once: true })
    return () => {
      window.removeEventListener('pointerdown', enableAudio)
      window.removeEventListener('keydown', enableAudio)
      audioContext.current?.close().catch(() => {})
    }
  }, [])

  const hasReadyOrder = (orders ?? []).some((order) => order.status === 'READY')
  const readyOrder = (orders ?? []).find((order) => order.status === 'READY')

  useEffect(() => {
    const context = audioContext.current
    if (!audioEnabled || !hasReadyOrder || !context) return

    const playTone = (frequency, startTime) => {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(0.0001, startTime)
      gain.gain.exponentialRampToValueAtTime(0.2, startTime + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.2)
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start(startTime)
      oscillator.stop(startTime + 0.21)
    }

    const playAlarm = () => {
      context.resume().then(() => {
        const now = context.currentTime
        playTone(880, now)
        playTone(660, now + 0.25)
      }).catch(() => {})
    }

    playAlarm()
    const interval = window.setInterval(playAlarm, 1_000)
    return () => window.clearInterval(interval)
  }, [audioEnabled, hasReadyOrder])

  useEffect(() => {
    if (!readyOrder || ratingOrder || ratingQueue.length > 0) return
    const dialog = pickupDialog.current
    const focusable = () => [...(dialog?.querySelectorAll('button:not(:disabled)') ?? [])]
    focusable()[0]?.focus()
    const keepFocusInDialog = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        return
      }
      if (event.key !== 'Tab') return
      const buttons = focusable()
      if (!buttons.length) return
      const first = buttons[0]
      const last = buttons[buttons.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', keepFocusInDialog)
    return () => window.removeEventListener('keydown', keepFocusInDialog)
  }, [readyOrder?.id, Boolean(ratingOrder), ratingQueue.length])

  useEffect(() => {
    if (!ratingOrder) return
    ratingPromptDialog.current?.querySelector('button:not(:disabled)')?.focus()
  }, [ratingOrder?.id])

  useEffect(() => {
    if (ratingOrder || ratingQueue.length === 0) return
    const nextOrder = ratingQueue[0]
    setRatingQueue((queue) => queue.slice(1))
    setRatingOrder(nextOrder)
    const seenKey = `rating-requested:${user.id}`
    let seenIds = new Set()
    try {
      seenIds = new Set(JSON.parse(localStorage.getItem(seenKey) || '[]'))
    } catch {
      // Keep the prompt from repeating in this page session if storage is unavailable.
    }
    seenIds.add(nextOrder.id)
    seenRatingRequestIds.current = new Set([...seenRatingRequestIds.current, nextOrder.id])
    try {
      localStorage.setItem(seenKey, JSON.stringify([...seenIds]))
    } catch {
      // The prompt still works for this page session.
    }
  }, [ratingOrder, ratingQueue, user.id])

  const itemsById = useMemo(
    () => new Map((cartMenu ?? []).flatMap((category) => category.items.map((item) => [item.id, item]))),
    [cartMenu],
  )
  const cartLines = cart.lines.map((line) => {
    const item = itemsById.get(line.menuItemId)
    if (!item) return null
    const optionMap = new Map((item.optionGroups ?? []).flatMap((group) => group.options.map((option) => [option.id, option])))
    const selectedOptions = line.selectedOptionIds.map((id) => optionMap.get(id)).filter(Boolean)
    const activeGroups = (item.optionGroups ?? []).filter((group) => group.active !== false)
    const configurationValid = selectedOptions.length === line.selectedOptionIds.length
      && selectedOptions.every((option) => option.available)
      && activeGroups.every((group) => {
        const count = line.selectedOptionIds.filter((id) => group.options.some((option) => option.id === id)).length
        return count >= group.minSelections && (group.maxSelections == null || count <= group.maxSelections)
          && (group.selectionType !== 'SINGLE' || count <= 1)
      })
    const unitPrice = Number(item.finalPrice) + selectedOptions.reduce((sum, option) => sum + Number(option.additionalPrice), 0)
    return { ...line, item, selectedOptions, configurationValid, unitPrice }
  }).filter(Boolean)
  const hasCart = cart.lines.length > 0
  const cartQuantity = cart.lines.reduce((total, line) => total + line.qty, 0)
  const orderable = cartLines.filter((line) => line.item.available && line.configurationValid)
  const soldOutInCart = cartLines.length - orderable.length
  const itemCount = orderable.reduce((total, line) => total + line.qty, 0)
  const total = orderable.reduce((sum, line) => sum + line.unitPrice * line.qty, 0)

  const load = useCallback(async () => {
    try {
      const nextOrders = await api('/orders')
      const previousStatuses = previousPaymentStatuses.current
      let seenPaidOrderIds = new Set()
      const seenKey = `payment-confirmed:${user.id}`
      try {
        seenPaidOrderIds = new Set(JSON.parse(localStorage.getItem(seenKey) || '[]'))
      } catch {
        // Keep the payment confirmation usable when browser storage is unavailable.
      }
      seenPaidOrderIds = new Set([...seenPaidOrderIds, ...seenPaymentIds.current])
      const unannouncedPayments = nextOrders.filter((order) => order.paymentStatus === 'PAID'
        && order.paymentRequestedAt != null
        && !['COMPLETED', 'CANCELLED'].includes(order.status)
        && !seenPaidOrderIds.has(order.id)
        && (!previousStatuses || previousStatuses.get(order.id) !== 'PAID'))

      let seenRatingIds = new Set()
      const ratingSeenKey = `rating-requested:${user.id}`
      try {
        seenRatingIds = new Set(JSON.parse(localStorage.getItem(ratingSeenKey) || '[]'))
      } catch {
        // Keep the review prompt usable when browser storage is unavailable.
      }
      seenRatingIds = new Set([...seenRatingIds, ...seenRatingRequestIds.current])
      const pendingRatings = nextOrders.filter((order) => order.paymentStatus === 'PAID'
        && order.status !== 'CANCELLED'
        && order.customerRating == null
        && !seenRatingIds.has(order.id))
      if (pendingRatings.length) {
        setRatingQueue((current) => {
          const queuedIds = new Set([...(ratingOrder ? [ratingOrder.id] : []), ...current.map((order) => order.id)])
          return [...current, ...pendingRatings.filter((order) => !queuedIds.has(order.id))]
        })
      }
      if (unannouncedPayments.length) {
        setPaymentConfirmations((current) => {
          const merged = new Map(current.map((order) => [order.id, order]))
          unannouncedPayments.forEach((order) => merged.set(order.id, order))
          return [...merged.values()].sort((a, b) =>
            new Date(b.paidAt ?? b.updatedAt) - new Date(a.paidAt ?? a.updatedAt),
          )
        })
        unannouncedPayments.forEach((order) => seenPaidOrderIds.add(order.id))
        seenPaymentIds.current = seenPaidOrderIds
        try {
          localStorage.setItem(seenKey, JSON.stringify([...seenPaidOrderIds]))
        } catch {
          // The notice can still be shown for this page session.
        }
      }
      previousPaymentStatuses.current = new Map(nextOrders.map((order) => [order.id, order.paymentStatus]))
      setOrders(nextOrders)
      setLoadError('')
    } catch (e) {
      setLoadError(e.message)
    }
  }, [user.id, ratingOrder])

  const confirmPickup = async (order) => {
    setActionError('')
    setBusyId(order.id)
    try {
      const updated = await api(`/orders/${order.id}/pickup`, { method: 'POST' })
      setOrders((list) => list.map((item) => (item.id === updated.id ? updated : item)))
      setPickupThanks({ orderId: updated.id })
    } catch (error) {
      setActionError(error.message)
      load()
    } finally {
      setBusyId(null)
    }
  }

  const submitRating = async () => {
    if (!ratingOrder || !ratingValue) return
    setActionError('')
    setBusyId(ratingOrder.id)
    try {
      const updated = await api(`/orders/${ratingOrder.id}/rating`, {
        method: 'POST',
        body: { rating: ratingValue, feedback: ratingFeedback.trim() || null },
      })
      setOrders((list) => list.map((item) => (item.id === updated.id ? updated : item)))
      setRatingOrder(null)
      setRatingValue(0)
      setRatingFeedback('')
    } catch (error) {
      setActionError(error.message)
      load()
    } finally {
      setBusyId(null)
    }
  }

  useEffect(() => {
    load()
  }, [load])

  const loadCartMenu = useCallback(async () => {
    try {
      const currentMenu = await api('/menu')
      setCartMenu(currentMenu)
      setCartMenuError('')
      return currentMenu
    } catch (error) {
      setCartMenuError(error.message)
      return null
    }
  }, [])

  useEffect(() => {
    if (hasCart) loadCartMenu()
  }, [hasCart, loadCartMenu])

  useEffect(() => {
    if (cartMenu) cart.retain((id) => itemsById.has(id))
  }, [cartMenu, cart.retain, itemsById])

  const loadPaymentQr = useCallback(async () => {
    try {
      setPaymentQr(await api('/payment/qr'))
      setPaymentQrError('')
    } catch (e) {
      setPaymentQrError(e.message)
    }
  }, [])

  useEffect(() => {
    loadPaymentQr()
  }, [loadPaymentQr])

  const active = (orders ?? []).filter((o) => isActive(o.status))
  const past = (orders ?? []).filter((o) => !isActive(o.status))
  const awaitingPaymentVerification = (orders ?? []).some((order) =>
    order.paymentRequestedAt != null
      && order.paymentStatus !== 'PAID'
      && order.status !== 'CANCELLED',
  )

  // Follow the kitchen's progress while anything is still being worked on.
  // Keep checking while an admin still needs to verify submitted payment, even if the kitchen
  // has already completed the order. The first PAID response queues its review prompt.
  usePolling(load, POLL_MS, active.length > 0 || awaitingPaymentVerification)
  usePolling(loadPaymentQr, POLL_MS, active.length > 0)

  const cancel = (order) => {
    setConfirmation({
      title: 'Cancel this order?',
      message: `Order #${order.id} will be cancelled.`,
      confirmLabel: 'Cancel order',
      onConfirm: () => cancelOrder(order),
    })
  }

  const cancelOrder = async (order) => {
    setActionError('')
    setBusyId(order.id)
    try {
      const updated = await api(`/orders/${order.id}/cancel`, { method: 'POST' })
      setOrders((list) => list.map((o) => (o.id === updated.id ? updated : o)))
    } catch (e) {
      setActionError(e.message)
      load()
    } finally {
      setBusyId(null)
    }
  }

  const finishPayment = async (order) => {
    setActionError('')
    setBusyId(order.id)
    try {
      const updated = await api(`/orders/${order.id}/payment/finished`, { method: 'POST' })
      setOrders((list) => list.map((o) => (o.id === updated.id ? updated : o)))
    } catch (e) {
      setActionError(e.message)
      load()
    } finally {
      setBusyId(null)
    }
  }

  const downloadReceipt = async (order) => {
    try {
      await downloadOrderReceipt(order)
      setActionError('')
    } catch (error) {
      setActionError(error.message)
    }
  }

  const placeOrder = async () => {
    setCheckoutError('')
    if (!paymentMethod) {
      setCheckoutError('Choose Cash or KPay to continue.')
      return
    }
    if (soldOutInCart > 0) {
      setCheckoutError('Remove sold-out items before placing your order.')
      return
    }
    if (itemCount === 0) {
      setCheckoutError('Add an available menu item before placing your order.')
      return
    }
    if (paymentMethod === 'KPAY' && !paymentQr?.imageUrl) {
      setCheckoutError('KPay is not available yet. Please choose cash or try again later.')
      return
    }

    setPlacing(true)
    try {
      const refreshedMenu = await loadCartMenu()
      if (!refreshedMenu) {
        setCheckoutError('Could not refresh the menu. Please try again before placing your order.')
        return
      }
      const latestItems = new Map(refreshedMenu.flatMap((category) => category.items.map((item) => [item.id, item])))
      const priceChanged = orderable.some(({ item, selectedOptionIds, unitPrice }) => {
        const latest = latestItems.get(item.id)
        if (!latest || !latest.available) return true
        const latestOptions = new Map((latest.optionGroups ?? []).flatMap((group) => group.options.map((option) => [option.id, option])))
        if (selectedOptionIds.some((id) => !latestOptions.get(id)?.available)) return true
        if ((latest.optionGroups ?? []).some((group) => {
          const count = selectedOptionIds.filter((id) => group.options.some((option) => option.id === id)).length
          return count < group.minSelections || (group.maxSelections != null && count > group.maxSelections)
            || (group.selectionType === 'SINGLE' && count > 1)
        })) return true
        const latestUnitPrice = Number(latest.finalPrice)
          + selectedOptionIds.reduce((sum, id) => sum + Number(latestOptions.get(id).additionalPrice), 0)
        return latestUnitPrice.toFixed(2) !== Number(unitPrice).toFixed(2)
      })
      if (priceChanged) {
        setCheckoutError('The menu price or availability changed. Review your order and place it again.')
        return
      }

      const order = await api('/orders', {
        method: 'POST',
        body: {
          items: orderable.map((line) => ({ menuItemId: line.item.id, quantity: line.qty,
            selectedOptionIds: line.selectedOptionIds, note: line.note || null })),
          paymentMethod,
          note: note.trim() || null,
        },
      })
      cart.clear()
      setPlacedOrder(order)
      setOrders((list) => [order, ...(list ?? [])])
      setPaymentMethod('')
      setNote('')
    } catch (error) {
      setCheckoutError(error.message)
      if (error.status === 409) loadCartMenu()
    } finally {
      setPlacing(false)
    }
  }

  const renderCard = (order) => (
    <OrderCard key={order.id} order={order} highlight={order.id === placedOrderId}
      busy={busyId === order.id} paymentQr={paymentQr} paymentQrError={paymentQrError}
      onCancel={() => cancel(order)} onFinishPayment={() => finishPayment(order)}
      onDownloadReceipt={() => downloadReceipt(order)} />
  )

  return (
    <main className="container narrow">
      <div className="section-head orders-page-head">
        <div>
          <span className="eyebrow">YOUR TABLE, YOUR TIMELINE</span>
          <h1>My orders</h1>
          <p className="muted small">{active.length > 0 ? 'Status updates automatically.' : 'Your order history.'}</p>
        </div>
        <Link className="btn btn-primary" to="/">Order more</Link>
      </div>

      <section className="card checkout-cart" aria-labelledby="checkout-title">
        <div className="checkout-heading">
          <div>
            <span className="eyebrow">READY WHEN YOU ARE</span>
            <h2 id="checkout-title">Your cart</h2>
            <p className="muted small">Review your items and choose how you&apos;d like to pay.</p>
          </div>
          {cartQuantity > 0 && <span className="badge badge-primary">{cartQuantity} {cartQuantity === 1 ? 'item' : 'items'}</span>}
        </div>

        {cartQuantity === 0 ? (
          <p className="muted small checkout-empty">Your cart is empty. <Link to="/">Browse the menu</Link> to get started.</p>
        ) : cartMenu === null ? (
          cartMenuError
            ? <div className="alert alert-error">{cartMenuError} <button type="button" className="link" onClick={loadCartMenu}>Retry</button></div>
            : <div className="spinner" />
        ) : (
          <>
            <ul className="checkout-lines">
              {cartLines.map((line) => {
                const { item, qty, key, selectedOptions, note: itemNote, unitPrice, configurationValid } = line
                return <li key={key} className={`checkout-line ${item.available && configurationValid ? '' : 'sold-out'}`}>
                  <div className="checkout-line-info">
                    <strong>{item.name}</strong>
                    {selectedOptions.length > 0 && <span className="muted small">{selectedOptions.map((option) =>
                      `${option.name}${Number(option.additionalPrice) > 0 ? ` (+${formatPrice(option.additionalPrice)})` : ''}`).join(' · ')}</span>}
                    {itemNote && <span className="muted small">Note: {itemNote}</span>}
                    <span className="muted small">{!item.available ? 'Sold out; remove to continue'
                      : !configurationValid ? 'An option is no longer available; remove and add this item again'
                        : `${formatPrice(unitPrice)} each`}</span>
                  </div>
                  <span className="checkout-line-total">
                    {item.available && configurationValid ? formatPrice(unitPrice * qty) : '—'}
                  </span>
                  {item.available && configurationValid
                    ? <Stepper value={qty} label={item.name} onChange={(quantity) => cart.setQty(key, quantity)} />
                    : <button type="button" className="btn btn-small btn-ghost"
                      onClick={() => cart.setQty(key, 0)}>Remove</button>}
                </li>
              })}
            </ul>

            <label className="note-field">
              Note for the kitchen <span className="muted">(optional)</span>
              <textarea rows={2} maxLength={300} placeholder="e.g. no onions, extra spicy" value={note}
                onChange={(event) => setNote(event.target.value)} />
            </label>

            <fieldset className="payment-methods">
              <legend>Choose payment method <span aria-hidden="true">*</span></legend>
              <label className={`payment-option ${paymentMethod === 'CASH' ? 'selected' : ''}`}>
                <input type="radio" name="paymentMethod" value="CASH" checked={paymentMethod === 'CASH'}
                  onChange={() => setPaymentMethod('CASH')} />
                <span className="payment-option-copy">
                  <strong>Cash</strong>
                  <span className="muted small">Pay an administrator in person.</span>
                </span>
                <span className="payment-option-icon" aria-hidden="true">$</span>
              </label>
              <label className={`payment-option ${paymentMethod === 'KPAY' ? 'selected' : ''}`}>
                <input type="radio" name="paymentMethod" value="KPAY" checked={paymentMethod === 'KPAY'}
                  onChange={() => setPaymentMethod('KPAY')} />
                <span className="payment-option-copy">
                  <strong>KPay</strong>
                  <span className="muted small">Scan the QR code to pay.</span>
                </span>
                <span className="payment-option-icon" aria-hidden="true">QR</span>
              </label>
            </fieldset>

            {paymentMethod === 'KPAY' && (
              <div className="checkout-qr">
                {paymentQrError ? (
                  <div className="alert alert-error">{paymentQrError}</div>
                ) : paymentQr?.imageUrl ? (
                  <>
                    <img className="payment-qr-image" src={assetUrl(paymentQr.imageUrl)} alt="KPay payment QR code" />
                    <p className="muted small">Scan this QR with KPay. After placing your order, confirm payment from its order details.</p>
                  </>
                ) : (
                  <p className="muted small">KPay QR is not configured. Choose cash or contact an administrator.</p>
                )}
              </div>
            )}
            {paymentMethod === 'CASH' && (
              <div className="alert alert-info">Your order will be sent to the administrator for cash payment confirmation.</div>
            )}

            <div className="cart-total checkout-total">
              <span>Total</span>
              <strong>{formatPrice(total)}</strong>
            </div>
            {soldOutInCart > 0 && <div className="alert alert-warning">Remove the sold-out items to place your order.</div>}
            {checkoutError && <div className="alert alert-error">{checkoutError}</div>}
            <div className="cart-actions checkout-actions">
              <button type="button" className="btn btn-primary btn-block" onClick={placeOrder}
                disabled={placing || itemCount === 0 || soldOutInCart > 0 || !paymentMethod
                  || (paymentMethod === 'KPAY' && !paymentQr?.imageUrl)}>
                {placing ? 'Placing order…' : 'Place order'}
              </button>
              <button type="button" className="btn btn-ghost btn-block" onClick={cart.clear} disabled={placing}>Clear cart</button>
            </div>
          </>
        )}
      </section>

      {placedOrderId && (
        <div className="alert alert-success" role="status">
          Order #{placedOrderId} placed. {placedOrder?.paymentMethod === 'CASH'
            ? 'The administrator has been notified to confirm your cash payment.'
            : 'You can follow its progress and finish KPay confirmation below.'}
        </div>
      )}
      {loadError && <div className="alert alert-error">{loadError} <button className="link" onClick={load}>Retry</button></div>}
      {actionError && <div className="alert alert-error">{actionError}</div>}
      {pickupThanks && (
        <div className="alert alert-success" role="status">
          Pickup confirmed for order #{pickupThanks.orderId}. Thank you!
          <button type="button" className="link" aria-label="Dismiss pickup confirmation"
            onClick={() => setPickupThanks(null)}>Dismiss</button>
        </div>
      )}
      {paymentConfirmations.map((order) => (
        <section key={order.id} className="payment-confirmed-card" role="status">
          <span className="payment-confirmed-mark" aria-hidden="true">✓</span>
          <div>
            <strong>Payment received</strong>
            <p>Payment for order #{order.id} has been confirmed. Thank you!</p>
          </div>
          <button type="button" className="payment-confirmed-close" aria-label={`Dismiss payment confirmation for order ${order.id}`}
            onClick={() => setPaymentConfirmations((list) => list.filter((item) => item.id !== order.id))}>×</button>
        </section>
      ))}

      {orders === null ? (
        !loadError && <div className="spinner" />
      ) : orders.length === 0 ? (
        <div className="card empty">
          <p className="muted">You haven&apos;t ordered anything yet.</p>
          <Link className="btn btn-primary" to="/">Browse the menu</Link>
        </div>
      ) : (
        <>
          {active.length > 0 && (
            <>
              <h2 className="list-title">In progress</h2>
              <div className="order-list">{active.map(renderCard)}</div>
            </>
          )}
          {past.length > 0 && (
            <>
              <h2 className="list-title">Past orders</h2>
              <div className="order-list">{past.map(renderCard)}</div>
            </>
          )}
        </>
      )}
      {confirmation && (
        <ConfirmationCard {...confirmation}
          onConfirm={() => {
            const action = confirmation.onConfirm
            setConfirmation(null)
            action()
          }}
          onClose={() => setConfirmation(null)} />
      )}
      {ratingOrder && (
        <div className="pickup-alert-backdrop">
          <section ref={ratingPromptDialog} className="pickup-alert-card rating-prompt-card" role="dialog" aria-modal="true"
            aria-labelledby="rating-prompt-title" aria-describedby="rating-prompt-message">
            <button type="button" className="rating-prompt-close" aria-label="Close rating form"
              disabled={busyId === ratingOrder.id}
              onClick={() => {
                setRatingOrder(null)
                setRatingValue(0)
                setRatingFeedback('')
                setActionError('')
              }}>×</button>
            <span className="eyebrow">ORDER #{ratingOrder.id}</span>
            <h2 id="rating-prompt-title">How was your ordering experience?</h2>
            <p id="rating-prompt-message">Your rating is optional and helps us improve.</p>
            <div className="pickup-rating" role="group" aria-label="Rate your order from 1 to 5 stars">
              <div className="pickup-rating-stars">
                {[1, 2, 3, 4, 5].map((rating) => (
                  <button key={rating} type="button" className={`pickup-rating-star ${ratingValue >= rating ? 'selected' : ''}`}
                    aria-label={`${rating} out of 5 stars`} aria-pressed={ratingValue === rating}
                    onClick={() => setRatingValue(rating)}>★</button>
                ))}
              </div>
            </div>
            <label className="rating-feedback-label" htmlFor="rating-feedback">
              Comment <span className="muted small">(optional)</span>
              <textarea id="rating-feedback" rows={3} maxLength={500} value={ratingFeedback}
                placeholder="Tell us what you think" onChange={(event) => setRatingFeedback(event.target.value)} />
            </label>
            {actionError && <div className="alert alert-error pickup-alert-error">{actionError}</div>}
            <button type="button" className="btn btn-primary pickup-confirm-button"
              disabled={busyId === ratingOrder.id || ratingValue === 0} onClick={submitRating}>
              {busyId === ratingOrder.id ? 'Submitting…' : 'Submit rating'}
            </button>
          </section>
        </div>
      )}
      {readyOrder && !ratingOrder && ratingQueue.length === 0 && (
        <div className="pickup-alert-backdrop">
          <section ref={pickupDialog} className="pickup-alert-card" role="dialog" aria-modal="true"
            aria-labelledby="pickup-alert-title" aria-describedby="pickup-alert-message">
            <span className="pickup-alert-mark" aria-hidden="true">✓</span>
            <span className="eyebrow">ORDER #{readyOrder.id} IS READY</span>
            <h2 id="pickup-alert-title">Please pick up your order now</h2>
            <p id="pickup-alert-message">Your food is waiting at the pickup counter. Thank you for your order!</p>
            <p className="pickup-alert-hint">This alert will repeat until you confirm pickup.</p>
            {actionError && <div className="alert alert-error pickup-alert-error">{actionError}</div>}
            <button type="button" className="btn btn-primary pickup-confirm-button"
              disabled={busyId === readyOrder.id}
              onClick={() => confirmPickup(readyOrder)}>
              {busyId === readyOrder.id ? 'Submitting…' : 'I picked up my order'}
            </button>
          </section>
        </div>
      )}
    </main>
  )
}

function OrderCard({ order, highlight, busy, paymentQr, paymentQrError, onCancel, onFinishPayment, onDownloadReceipt }) {
  return (
    <article className={`order-card ${highlight ? 'highlight' : ''}`}>
      <header className="order-head">
        <div>
          <strong>Order #{order.id}</strong>
          <span className="muted small">{formatDate(order.createdAt)}</span>
        </div>
        <div className="order-badges">
          <StatusBadge status={order.status} />
          <PaymentMethodBadge method={order.paymentMethod} />
          <PaymentBadge status={order.paymentStatus} method={order.paymentMethod} />
        </div>
      </header>
      <OrderProgress status={order.status} />
      {order.status === 'READY' && (
        <div className="alert alert-success pickup-notification" role="status" aria-live="polite">
          <strong>Ready for pickup!</strong> Order #{order.id} is ready. Please collect your food.
        </div>
      )}
      <OrderLines order={order} />
      {order.paymentMethod === 'KPAY' && order.paymentStatus === 'UNPAID' && order.status === 'PENDING' && (
        <section className="payment-box" aria-label="KPay payment">
          <strong>Pay with KPay</strong>
          {paymentQrError ? (
            <div className="alert alert-error">{paymentQrError}</div>
          ) : paymentQr?.imageUrl ? (
            <img className="payment-qr-image" src={assetUrl(paymentQr.imageUrl)} alt="KPay payment QR code" />
          ) : (
            <p className="muted small">The administrator has not set up a KPay QR yet.</p>
          )}
          <p className="muted small">After paying, press Finish payment to notify the administrator.</p>
          <button type="button" className="btn btn-small btn-primary" disabled={busy || !paymentQr?.imageUrl}
            onClick={onFinishPayment}>Finish payment</button>
        </section>
      )}
      {order.paymentStatus === 'AWAITING_CONFIRMATION' && (
        <div className="alert alert-warning">{order.paymentMethod === 'CASH'
          ? 'Cash selected. Waiting for the administrator to confirm receipt.'
          : 'Payment submitted. Waiting for the administrator to confirm it.'}</div>
      )}
      {order.note && <p className="order-note">“{order.note}”</p>}
      <footer className="order-foot">
        <span>Total <strong>{formatPrice(order.total)}</strong></span>
        {order.status === 'READY' && (
          <button type="button" className="btn btn-small btn-secondary" onClick={onDownloadReceipt}>
            Download receipt PDF
          </button>
        )}
        {order.status === 'PENDING' && (order.paymentStatus === 'UNPAID'
          || (order.paymentMethod === 'CASH' && order.paymentStatus === 'AWAITING_CONFIRMATION')) && (
          <button type="button" className="btn btn-small btn-danger" disabled={busy} onClick={onCancel}>Cancel order</button>
        )}
      </footer>
    </article>
  )
}
