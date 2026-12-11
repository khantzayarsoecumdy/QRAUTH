import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { api, assetUrl } from '../api.js'
import { formatPrice, timeAgo } from '../format.js'
import { hasPermission, useAuth } from '../auth.jsx'
import { OrderLines, PaymentBadge, PaymentMethodBadge, StatusBadge, usePolling } from '../orders.jsx'

const POLL_MS = 10_000
const STATUS_FILTERS = [
  { key: 'ALL', label: 'All active' },
  { key: 'PENDING', label: 'New' },
  { key: 'PREPARING', label: 'Preparing' },
  { key: 'READY', label: 'Ready' },
]
const PAYMENT_FILTERS = [
  { key: 'ALL', label: 'All payments' },
  { key: 'UNPAID', label: 'Unpaid' },
  { key: 'AWAITING_CONFIRMATION', label: 'To verify' },
  { key: 'PAID', label: 'Paid' },
]

export default function AdminOrders() {
  const { user } = useAuth()
  const [orders, setOrders] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [paymentFilter, setPaymentFilter] = useState('ALL')
  const [query, setQuery] = useState('')
  const canManagePayments = hasPermission(user, 'PAYMENTS')

  const load = useCallback(async () => {
    try {
      setOrders(await api('/admin/orders'))
      setLoadError('')
    } catch (error) {
      setLoadError(error.message)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  usePolling(load, POLL_MS)

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^#/, '')
    return (orders ?? [])
      .filter((order) => statusFilter === 'ALL' || order.status === statusFilter)
      .filter((order) => paymentFilter === 'ALL' || order.paymentStatus === paymentFilter)
      .filter((order) => !q
        || String(order.id) === q
        || order.customerName.toLowerCase().includes(q)
        || order.customerUsername.toLowerCase().includes(q))
      .reverse()
  }, [orders, statusFilter, paymentFilter, query])

  const countStatus = (status) => (orders ?? []).filter((order) => order.status === status).length
  const awaitingPayment = (orders ?? []).filter((order) => order.paymentStatus !== 'PAID').length

  return (
    <main className="container">
      <div className="page-intro">
        <span className="eyebrow">Workspace · Kitchen</span>
        <h1>Order service</h1>
        <p className="muted">Open an order card to review details and take action.</p>
      </div>

      {canManagePayments && <PaymentQrPanel />}

      <div className="stats stats-4">
        <div className="stat"><span>{countStatus('PENDING')}</span>New</div>
        <div className="stat"><span>{countStatus('PREPARING')}</span>Preparing</div>
        <div className="stat"><span>{countStatus('READY')}</span>Ready</div>
        <div className="stat"><span>{awaitingPayment}</span>Payment to verify</div>
      </div>

      <section className="card">
        <div className="section-head">
          <div>
            <h2>Active orders</h2>
            <p className="muted small">Refreshes every {POLL_MS / 1000} seconds. Completed and cancelled orders are in Order history.</p>
          </div>
          <input className="search" type="search" placeholder="Order # or customer…" aria-label="Search active orders"
            value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>

        <div className="chips">
          {STATUS_FILTERS.map((filter) => (
            <button type="button" key={filter.key} className={`chip ${statusFilter === filter.key ? 'active' : ''}`}
              aria-pressed={statusFilter === filter.key} onClick={() => setStatusFilter(filter.key)}>
              {filter.label}{filter.key === 'ALL' ? ` (${orders?.length ?? 0})` : ` (${countStatus(filter.key)})`}
            </button>
          ))}
        </div>

        <div className="chips">
          {PAYMENT_FILTERS.map((filter) => (
            <button type="button" key={filter.key} className={`chip ${paymentFilter === filter.key ? 'active' : ''}`}
              aria-pressed={paymentFilter === filter.key} onClick={() => setPaymentFilter(filter.key)}>
              {filter.label} ({(orders ?? []).filter((order) => filter.key === 'ALL' || order.paymentStatus === filter.key).length})
            </button>
          ))}
        </div>

        {(orders ?? []).some((order) => order.paymentStatus === 'AWAITING_CONFIRMATION') && canManagePayments && (
          <div className="alert alert-warning">
            {(orders ?? []).some((order) => order.paymentStatus === 'AWAITING_CONFIRMATION' && order.paymentMethod === 'CASH')
              ? 'Cash payment needs confirmation. Open the order and confirm cash was received.'
              : 'Payment confirmation received. Review the transfer from the order details.'}
          </div>
        )}
        {loadError && <div className="alert alert-error">{loadError} <button type="button" className="link" onClick={load}>Retry</button></div>}

        {orders === null ? (
          !loadError && <div className="spinner" />
        ) : visible.length === 0 ? (
          <p className="empty muted">{query ? 'No orders match these filters.' : 'No open orders right now.'}</p>
        ) : (
          <div className="order-grid">
            {visible.map((order) => (
              <Link key={order.id} className="active-order-link" to={`/admin/orders/${order.id}`}>
                <article className={`card order-card active-order-card status-${order.status.toLowerCase()}`}>
                  <header className="order-head">
                    <div>
                      <strong>#{order.id} · {order.customerName}</strong>
                      <span className="muted small">
                        <span className="mono">@{order.customerUsername}</span> · <time dateTime={order.createdAt}>{timeAgo(order.createdAt)}</time>
                      </span>
                    </div>
                    <div className="order-badges">
                      <StatusBadge status={order.status} />
                      <PaymentMethodBadge method={order.paymentMethod} />
                      <PaymentBadge status={order.paymentStatus} method={order.paymentMethod} />
                    </div>
                  </header>
                  <OrderLines order={order} />
                  {order.paymentStatus === 'AWAITING_CONFIRMATION' && (
                    <p className="muted small payment-requested">
                      {order.paymentMethod === 'CASH' ? 'Cash payment requested' : 'Customer submitted payment'}
                      {' · '}{timeAgo(order.paymentRequestedAt || order.updatedAt)}
                    </p>
                  )}
                  {order.note && <p className="order-note">“{order.note}”</p>}
                  <footer className="order-foot">
                    <span>Total <strong>{formatPrice(order.total)}</strong></span>
                    <span className="history-open">Open order <span aria-hidden="true">→</span></span>
                  </footer>
                </article>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}

function PaymentQrPanel() {
  const [settings, setSettings] = useState(null)
  const [file, setFile] = useState(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      setSettings(await api('/payment/qr'))
      setError('')
    } catch (loadError) {
      setError(loadError.message)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const save = async (event) => {
    event.preventDefault()
    if (!file) {
      setError('Choose a KPay QR image first.')
      return
    }
    const form = event.currentTarget
    setError('')
    setSuccess('')
    setBusy(true)
    try {
      const body = new FormData()
      body.append('image', file)
      setSettings(await api('/admin/payment/qr', { method: 'POST', body }))
      setFile(null)
      form.reset()
      setSuccess('KPay QR saved. Customers with open orders will see it shortly.')
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card payment-qr-panel">
      <div>
        <h2>KPay payment QR</h2>
        <p className="muted small">Customers see this QR with unpaid orders. Replace it whenever your payment QR changes.</p>
        <p className="muted small">Use a PNG or JPEG image up to 5 MB and 4096 × 4096 pixels.</p>
      </div>
      {settings?.imageUrl && <img className="payment-qr-image" src={assetUrl(settings.imageUrl)} alt="Current KPay QR" />}
      {!settings?.imageUrl && <p className="muted small">No KPay QR uploaded yet. Select an image to add one.</p>}
      <form className="payment-qr-form" onSubmit={save}>
        <input type="file" accept="image/png,image/jpeg" aria-label="KPay QR image"
          onChange={(event) => {
            const selected = event.target.files?.[0] ?? null
            if (selected && selected.size > 5 * 1024 * 1024) {
              setFile(null)
              setSuccess('')
              setError('KPay QR image must be 5 MB or smaller.')
              event.target.value = ''
              return
            }
            setFile(selected)
            setError('')
            setSuccess('')
          }} />
        {file && <span className="muted small">{file.name}</span>}
        <button className="btn btn-small btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save KPay QR'}</button>
      </form>
      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success" role="status">{success}</div>}
    </section>
  )
}
