import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../api.js'
import { formatDate, formatPrice } from '../format.js'
import { PaymentBadge, PaymentMethodBadge, StatusBadge } from '../orders.jsx'

const HISTORY_FILTERS = [
  { key: 'ALL', label: 'All records' },
  { key: 'COMPLETED', label: 'Completed' },
  { key: 'CANCELLED', label: 'Cancelled' },
]

export default function AdminOrderHistory() {
  const [orders, setOrders] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [filter, setFilter] = useState('ALL')
  const [query, setQuery] = useState('')

  const load = useCallback(async () => {
    try {
      setOrders(await api('/admin/orders/history'))
      setLoadError('')
    } catch (error) {
      setLoadError(error.message)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^#/, '')
    return (orders ?? []).filter((order) => (filter === 'ALL' || order.status === filter)
      && (!q || String(order.id) === q
        || order.customerName.toLowerCase().includes(q)
        || order.customerUsername.toLowerCase().includes(q)))
  }, [orders, filter, query])

  const completed = (orders ?? []).filter((order) => order.status === 'COMPLETED')
  const cancelled = (orders ?? []).filter((order) => order.status === 'CANCELLED')
  const paidTotal = completed
    .filter((order) => order.paymentStatus === 'PAID')
    .reduce((sum, order) => sum + Number(order.total), 0)

  return (
    <main className="container">
      <div className="page-intro">
        <span className="eyebrow">Workspace · Records</span>
        <h1>Order history</h1>
        <p className="muted">Completed and cancelled orders stay here for your team.</p>
      </div>

      <div className="stats stats-4">
        <div className="stat"><span>{orders?.length ?? 0}</span>All records</div>
        <div className="stat"><span>{completed.length}</span>Completed</div>
        <div className="stat"><span>{cancelled.length}</span>Cancelled</div>
        <div className="stat"><span>{formatPrice(paidTotal)}</span>Paid total</div>
      </div>

      <section className="card">
        <div className="section-head">
          <div>
            <h2>Final orders</h2>
            <p className="muted small">Open a card to review the full order and customer visibility.</p>
          </div>
          <input className="search" type="search" placeholder="Order # or customer…" aria-label="Search order history"
            value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>

        <div className="chips">
          {HISTORY_FILTERS.map((item) => (
            <button type="button" key={item.key} className={`chip ${filter === item.key ? 'active' : ''}`}
              aria-pressed={filter === item.key} onClick={() => setFilter(item.key)}>
              {item.label}{item.key === 'ALL' ? ` (${orders?.length ?? 0})` : ` (${(orders ?? []).filter((o) => o.status === item.key).length})`}
            </button>
          ))}
        </div>

        {loadError && <div className="alert alert-error">{loadError} <button type="button" className="link" onClick={load}>Retry</button></div>}
        {orders === null ? (
          !loadError && <div className="spinner" />
        ) : visible.length === 0 ? (
          <p className="empty muted">{query ? 'No history records match your search.' : 'No completed or cancelled orders yet.'}</p>
        ) : (
          <div className="order-grid history-grid">
            {visible.map((order) => (
              <Link key={order.id} className="history-card-link" to={`/admin/orders/${order.id}`}>
                <article className={`card order-card history-card status-${order.status.toLowerCase()}`}>
                  <header className="order-head">
                    <div>
                      <strong>Order #{order.id} · {order.customerName}</strong>
                      <span className="muted small">@{order.customerUsername} · {formatDate(order.createdAt)}</span>
                    </div>
                    <div className="order-badges">
                      <StatusBadge status={order.status} />
                      <PaymentMethodBadge method={order.paymentMethod} />
                      <PaymentBadge status={order.paymentStatus} method={order.paymentMethod} />
                    </div>
                  </header>
                  <div className="history-card-foot">
                    <strong>{formatPrice(order.total)}</strong>
                    {order.customerRating != null && (
                      <span className="badge badge-green" aria-label={`Customer rating ${order.customerRating} out of 5`}>
                        {'★'.repeat(order.customerRating)}{'☆'.repeat(5 - order.customerRating)} {order.customerRating}/5
                      </span>
                    )}
                    {order.status === 'COMPLETED' && (
                      <span className={`badge ${order.customerVisible ? 'badge-green' : 'badge-gray'}`}>
                        {order.customerVisible ? 'Visible to customer' : 'Hidden from customer'}
                      </span>
                    )}
                    <span className="history-open">View details <span aria-hidden="true">→</span></span>
                  </div>
                </article>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}
