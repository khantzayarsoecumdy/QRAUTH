import { useCallback, useEffect, useState } from 'react'
import { api } from '../api.js'
import { formatPrice, timeAgo } from '../format.js'
import { isActive, OrderLines, StatusBadge, usePolling } from '../orders.jsx'

const POLL_MS = 10_000

const FILTERS = [
  { key: 'active', label: 'Active', test: (o) => isActive(o.status) },
  { key: 'COMPLETED', label: 'Completed', test: (o) => o.status === 'COMPLETED' },
  { key: 'CANCELLED', label: 'Cancelled', test: (o) => o.status === 'CANCELLED' },
  { key: 'all', label: 'All', test: () => true },
]

const NEXT_STEP = {
  PENDING: { status: 'PREPARING', label: 'Start preparing' },
  PREPARING: { status: 'READY', label: 'Mark ready' },
  READY: { status: 'COMPLETED', label: 'Complete' },
}

export default function AdminOrders() {
  const [orders, setOrders] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [filter, setFilter] = useState('active')
  const [query, setQuery] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [actionError, setActionError] = useState('')

  const load = useCallback(async () => {
    try {
      setOrders(await api('/admin/orders'))
      setLoadError('')
    } catch (e) {
      setLoadError(e.message)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  usePolling(load, POLL_MS)

  const setStatus = async (order, status) => {
    if (status === 'CANCELLED' && !window.confirm(`Cancel order #${order.id} for ${order.customerName}?`)) return
    setActionError('')
    setBusyId(order.id)
    try {
      const updated = await api(`/admin/orders/${order.id}/status`, { method: 'PATCH', body: { status } })
      setOrders((list) => list.map((o) => (o.id === updated.id ? updated : o)))
    } catch (e) {
      setActionError(e.message)
      load()
    } finally {
      setBusyId(null)
    }
  }

  const all = orders ?? []
  const count = (status) => all.filter((o) => o.status === status).length
  const today = new Date().toDateString()
  const todaysSales = all
    .filter((o) => o.status !== 'CANCELLED' && new Date(o.createdAt).toDateString() === today)
    .reduce((sum, o) => sum + Number(o.total), 0)

  const current = FILTERS.find((f) => f.key === filter)
  const q = query.trim().toLowerCase().replace(/^#/, '')
  let shown = all.filter(current.test).filter((o) => !q
    || String(o.id) === q
    || o.customerName.toLowerCase().includes(q)
    || o.customerUsername.toLowerCase().includes(q))
  // The server sends newest first; the kitchen queue reads better oldest first.
  if (filter === 'active') shown = [...shown].reverse()

  return (
    <main className="container">
      <div className="stats stats-4">
        <div className="stat"><span>{count('PENDING')}</span>New</div>
        <div className="stat"><span>{count('PREPARING')}</span>Preparing</div>
        <div className="stat"><span>{count('READY')}</span>Ready</div>
        <div className="stat"><span>{formatPrice(todaysSales)}</span>Sales today</div>
      </div>

      <section className="card">
        <div className="section-head">
          <div>
            <h2>Orders</h2>
            <p className="muted small">Refreshes every {POLL_MS / 1000} seconds.</p>
          </div>
          <input className="search" type="search" placeholder="Order # or customer…" aria-label="Search orders"
            value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>

        <div className="chips">
          {FILTERS.map((f) => (
            <button type="button" key={f.key} className={`chip ${filter === f.key ? 'active' : ''}`}
              aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
              {f.label} ({all.filter(f.test).length})
            </button>
          ))}
        </div>

        {loadError && <div className="alert alert-error">{loadError} <button className="link" onClick={load}>Retry</button></div>}
        {actionError && <div className="alert alert-error">{actionError}</div>}

        {orders === null ? (
          !loadError && <div className="spinner" />
        ) : shown.length === 0 ? (
          <p className="empty muted">
            {q ? 'No orders match your search.' : filter === 'active' ? 'No open orders right now.' : 'No orders here yet.'}
          </p>
        ) : (
          <div className="order-grid">
            {shown.map((order) => (
              <article key={order.id} className={`card order-card status-${order.status.toLowerCase()}`}>
                <header className="order-head">
                  <div>
                    <strong>#{order.id} · {order.customerName}</strong>
                    <span className="muted small">
                      <span className="mono">@{order.customerUsername}</span> · <time dateTime={order.createdAt}>{timeAgo(order.createdAt)}</time>
                    </span>
                  </div>
                  <StatusBadge status={order.status} />
                </header>
                <OrderLines order={order} />
                {order.note && <p className="order-note">“{order.note}”</p>}
                <footer className="order-foot">
                  <span>Total <strong>{formatPrice(order.total)}</strong></span>
                  {NEXT_STEP[order.status] && (
                    <div className="order-actions">
                      <button type="button" className="btn btn-small btn-danger" disabled={busyId === order.id}
                        onClick={() => setStatus(order, 'CANCELLED')}>Cancel</button>
                      <button type="button" className="btn btn-small btn-primary" disabled={busyId === order.id}
                        onClick={() => setStatus(order, NEXT_STEP[order.status].status)}>{NEXT_STEP[order.status].label}</button>
                    </div>
                  )}
                </footer>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}
