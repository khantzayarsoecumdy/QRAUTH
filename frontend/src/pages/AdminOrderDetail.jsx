import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { api } from '../api.js'
import { formatDate, formatPrice } from '../format.js'
import { hasPermission, useAuth } from '../auth.jsx'
import ConfirmationCard from '../components/ConfirmationCard.jsx'
import { OrderLines, OrderProgress, PaymentBadge, PaymentMethodBadge, StatusBadge } from '../orders.jsx'

const NEXT_STEP = {
  PENDING: { status: 'PREPARING', label: 'Start preparing' },
  PREPARING: { status: 'READY', label: 'Mark ready' },
  READY: { status: 'COMPLETED', label: 'Complete order' },
}

export default function AdminOrderDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [order, setOrder] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmation, setConfirmation] = useState(null)
  const canManageOrders = hasPermission(user, 'ORDERS')
  const canVerifyPayments = hasPermission(user, 'PAYMENTS')
  const canDeleteHistory = hasPermission(user, 'DELETE_HISTORY')
  const canChangeVisibility = hasPermission(user, 'ORDER_VISIBILITY')

  const load = useCallback(async () => {
    try {
      setOrder(await api(`/admin/orders/${id}`))
      setLoadError('')
    } catch (error) {
      setLoadError(error.message)
    }
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  const updateStatus = async (status) => {
    setBusy(true)
    setActionError('')
    try {
      setOrder(await api(`/admin/orders/${id}/status`, { method: 'PATCH', body: { status } }))
    } catch (error) {
      setActionError(error.message)
    } finally {
      setBusy(false)
    }
  }

  const askToCancel = () => setConfirmation({
    title: 'Cancel this order?',
    message: `Order #${id} will be cancelled. This action cannot be undone.`,
    confirmLabel: 'Cancel order',
    onConfirm: () => updateStatus('CANCELLED'),
  })

  const markPaid = async () => {
    setBusy(true)
    setActionError('')
    try {
      setOrder(await api(`/admin/orders/${id}/payment/paid`, { method: 'POST' }))
    } catch (error) {
      setActionError(error.message)
    } finally {
      setBusy(false)
    }
  }

  const setCustomerVisible = async () => {
    setBusy(true)
    setActionError('')
    try {
      setOrder(await api(`/admin/orders/${id}/visibility`, {
        method: 'PATCH',
        body: { customerVisible: !order.customerVisible },
      }))
    } catch (error) {
      setActionError(error.message)
    } finally {
      setBusy(false)
    }
  }

  const askToDelete = () => setConfirmation({
    title: 'Delete this history record?',
    message: `Order #${id} and its saved items will be permanently deleted.`,
    confirmLabel: 'Delete order',
    onConfirm: async () => {
      setBusy(true)
      setActionError('')
      try {
        await api(`/admin/orders/history/${id}`, { method: 'DELETE' })
        navigate('/admin/orders/history', { replace: true })
      } catch (error) {
        setActionError(error.message)
        setBusy(false)
      }
    },
  })

  const closeConfirmation = () => setConfirmation(null)
  const backPath = order?.status && ['COMPLETED', 'CANCELLED'].includes(order.status)
    ? '/admin/orders/history'
    : '/admin/orders'

  return (
    <main className="container narrow">
      <Link className="back-link" to={backPath}>← Back to {backPath.endsWith('history') ? 'order history' : 'orders'}</Link>
      {loadError && <div className="alert alert-error">{loadError} <button type="button" className="link" onClick={load}>Retry</button></div>}
      {actionError && <div className="alert alert-error">{actionError}</div>}
      {!order && !loadError ? (
        <div className="spinner" />
      ) : order && (
        <>
          <div className="page-intro order-detail-intro">
            <span className="eyebrow">Order details · #{order.id}</span>
            <h1>{order.customerName}</h1>
            <p className="muted">@{order.customerUsername} · Placed {formatDate(order.createdAt)}</p>
          </div>

          <article className={`card order-detail-card status-${order.status.toLowerCase()}`}>
            <header className="order-detail-head">
              <div>
                <span className="muted small">Order total</span>
                <strong className="order-detail-total">{formatPrice(order.total)}</strong>
              </div>
              <div className="order-badges">
                <StatusBadge status={order.status} />
                <PaymentMethodBadge method={order.paymentMethod} />
                <PaymentBadge status={order.paymentStatus} method={order.paymentMethod} />
              </div>
            </header>

            <OrderProgress status={order.status} />
            <OrderLines order={order} />
            {order.note && <p className="order-note">“{order.note}”</p>}
            <dl className="order-metadata">
              <dt>Created</dt><dd>{formatDate(order.createdAt)}</dd>
              <dt>Last updated</dt><dd>{formatDate(order.updatedAt)}</dd>
              <dt>Payment submitted</dt><dd>{formatDate(order.paymentRequestedAt)}</dd>
              <dt>Paid at</dt><dd>{formatDate(order.paidAt)}</dd>
              {order.customerRating != null && <>
                <dt>Customer rating</dt><dd>{'★'.repeat(order.customerRating)}{'☆'.repeat(5 - order.customerRating)} ({order.customerRating}/5)</dd>
                {order.customerFeedback && <><dt>Customer comment</dt><dd>{order.customerFeedback}</dd></>}
              </>}
            </dl>

            {order.status === 'COMPLETED' && (
              <section className="visibility-panel">
                <div>
                  <strong>Customer history visibility</strong>
                  <p className="muted small">
                    {order.customerVisible
                      ? 'This completed order is visible in the customer account.'
                      : 'Completed orders are hidden from the customer by default.'}
                  </p>
                </div>
                {(user.role === 'SUPER_ADMIN' || canChangeVisibility) && (
                  <button type="button" className="btn btn-secondary" disabled={busy} onClick={setCustomerVisible}>
                    {order.customerVisible ? 'Hide from customer' : 'Make visible'}
                  </button>
                )}
              </section>
            )}

            {(canManageOrders || canVerifyPayments || canDeleteHistory || canChangeVisibility) && (
              <footer className="detail-actions">
                {order.paymentStatus !== 'PAID' && !['COMPLETED', 'CANCELLED'].includes(order.status) && canVerifyPayments && (
                  <button type="button" className="btn btn-primary" disabled={busy} onClick={markPaid}>
                    {order.paymentMethod === 'CASH' ? 'Confirm cash received' : 'Verify & mark paid'}
                  </button>
                )}
                {NEXT_STEP[order.status] && canManageOrders && (
                  <>
                    {order.paymentStatus !== 'PAID' && (
                      <button type="button" className="btn btn-danger" disabled={busy} onClick={askToCancel}>Cancel order</button>
                    )}
                    <button type="button" className="btn btn-primary" disabled={busy
                      || (order.status === 'PENDING' && order.paymentStatus !== 'PAID')}
                      onClick={() => updateStatus(NEXT_STEP[order.status].status)}>
                      {NEXT_STEP[order.status].label}
                    </button>
                  </>
                )}
                {['COMPLETED', 'CANCELLED'].includes(order.status) && canDeleteHistory && (
                  <button type="button" className="btn btn-danger" disabled={busy} onClick={askToDelete}>Delete history record</button>
                )}
              </footer>
            )}
          </article>
        </>
      )}

      {confirmation && (
        <ConfirmationCard {...confirmation}
          onConfirm={() => {
            const action = confirmation.onConfirm
            setConfirmation(null)
            action()
          }}
          onClose={closeConfirmation} />
      )}
    </main>
  )
}
