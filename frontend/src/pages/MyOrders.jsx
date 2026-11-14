import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { api } from '../api.js'
import { formatDate, formatPrice } from '../format.js'
import { isActive, OrderLines, OrderProgress, StatusBadge, usePolling } from '../orders.jsx'

const POLL_MS = 10_000

export default function MyOrders() {
  const location = useLocation()
  const placedOrderId = location.state?.placedOrderId
  const [orders, setOrders] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [actionError, setActionError] = useState('')

  const load = useCallback(async () => {
    try {
      setOrders(await api('/orders'))
      setLoadError('')
    } catch (e) {
      setLoadError(e.message)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const active = (orders ?? []).filter((o) => isActive(o.status))
  const past = (orders ?? []).filter((o) => !isActive(o.status))

  // Follow the kitchen's progress while anything is still being worked on.
  usePolling(load, POLL_MS, active.length > 0)

  const cancel = async (order) => {
    if (!window.confirm(`Cancel order #${order.id}?`)) return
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

  const renderCard = (order) => (
    <OrderCard key={order.id} order={order} highlight={order.id === placedOrderId}
      busy={busyId === order.id} onCancel={() => cancel(order)} />
  )

  return (
    <main className="container narrow">
      <div className="section-head">
        <div>
          <h1>My orders</h1>
          <p className="muted small">{active.length > 0 ? 'Status updates automatically.' : 'Your order history.'}</p>
        </div>
        <Link className="btn btn-primary" to="/">Order more</Link>
      </div>

      {placedOrderId && (
        <div className="alert alert-success">Order #{placedOrderId} placed. You can follow its progress here.</div>
      )}
      {loadError && <div className="alert alert-error">{loadError} <button className="link" onClick={load}>Retry</button></div>}
      {actionError && <div className="alert alert-error">{actionError}</div>}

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
    </main>
  )
}

function OrderCard({ order, highlight, busy, onCancel }) {
  return (
    <article className={`card order-card ${highlight ? 'highlight' : ''}`}>
      <header className="order-head">
        <div>
          <strong>Order #{order.id}</strong>
          <span className="muted small">{formatDate(order.createdAt)}</span>
        </div>
        <StatusBadge status={order.status} />
      </header>
      <OrderProgress status={order.status} />
      {order.status === 'READY' && <div className="alert alert-success">Your order is ready. Please collect it.</div>}
      <OrderLines order={order} />
      {order.note && <p className="order-note">“{order.note}”</p>}
      <footer className="order-foot">
        <span>Total <strong>{formatPrice(order.total)}</strong></span>
        {order.status === 'PENDING' && (
          <button type="button" className="btn btn-small btn-danger" disabled={busy} onClick={onCancel}>Cancel order</button>
        )}
      </footer>
    </article>
  )
}
