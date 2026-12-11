import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../api.js'
import { formatDate } from '../format.js'
import ConfirmationCard from '../components/ConfirmationCard.jsx'
import QrModal from '../components/QrModal.jsx'
import { useAuth } from '../auth.jsx'

const EMPTY_FORM = { fullName: '', username: '', email: '' }

export default function AdminDashboard() {
  const { user } = useAuth()
  const isSuperAdmin = user?.role === 'SUPER_ADMIN'
  const [users, setUsers] = useState([])
  const [loadingList, setLoadingList] = useState(true)
  const [listError, setListError] = useState('')
  const [query, setQuery] = useState('')
  const [qrResult, setQrResult] = useState(null) // { data, title }
  const [busyId, setBusyId] = useState(null)
  const [actionError, setActionError] = useState('')
  const [confirmation, setConfirmation] = useState(null)
  const [reviewSummary, setReviewSummary] = useState(null)
  const [reviewsLoading, setReviewsLoading] = useState(false)
  const [reviewsError, setReviewsError] = useState('')

  const loadUsers = useCallback(async () => {
    setListError('')
    try {
      setUsers(await api('/admin/users'))
    } catch (e) {
      setListError(e.message)
    } finally {
      setLoadingList(false)
    }
  }, [])

  useEffect(() => {
    loadUsers()
  }, [loadUsers])

  useEffect(() => {
    if (!isSuperAdmin) return undefined
    let active = true
    setReviewsLoading(true)
    api('/admin/reviews')
      .then((summary) => { if (active) setReviewSummary(summary) })
      .catch((error) => { if (active) setReviewsError(error.message) })
      .finally(() => { if (active) setReviewsLoading(false) })
    return () => { active = false }
  }, [isSuperAdmin])

  const replaceUser = (updated) => setUsers((list) => list.map((u) => (u.id === updated.id ? updated : u)))

  const runAction = async (id, fn) => {
    setActionError('')
    setBusyId(id)
    try {
      await fn()
    } catch (e) {
      setActionError(e.message)
    } finally {
      setBusyId(null)
    }
  }

  const regenerate = (u) => {
    setConfirmation({
      title: 'Generate a new QR code?',
      message: `The current QR code for ${u.fullName} will stop working, and they will be signed out everywhere.`,
      confirmLabel: 'Generate new QR',
      onConfirm: () => runAction(u.id, async () => {
        const res = await api(`/admin/users/${u.id}/regenerate-qr`, { method: 'POST' })
        replaceUser(res.user)
        setQrResult({ data: res, title: 'New QR code generated' })
      }),
    })
  }

  const toggleEnabled = (u) => {
    runAction(u.id, async () => {
      replaceUser(await api(`/admin/users/${u.id}/status`, { method: 'PATCH', body: { enabled: !u.enabled } }))
    })
  }

  const remove = (u) => {
    setConfirmation({
      title: 'Delete this account?',
      message: `The account for ${u.fullName} (@${u.username}) will be deleted. This cannot be undone.`,
      confirmLabel: 'Delete account',
      onConfirm: () => runAction(u.id, async () => {
        await api(`/admin/users/${u.id}`, { method: 'DELETE' })
        setUsers((list) => list.filter((x) => x.id !== u.id))
      }),
    })
  }

  const onCreated = (res) => {
    setUsers((list) => [res.user, ...list])
    setQrResult({ data: res, title: 'QR login account created' })
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return users
    return users.filter((u) => [u.fullName, u.username, u.email].some((v) => v?.toLowerCase().includes(q)))
  }, [users, query])

  const activeCount = users.filter((u) => u.enabled).length

  // The top bar (brand, navigation, sign out) comes from the shared Shell layout.
  return (
    <>
      <main className="container">
        <div className="page-intro">
          <span className="eyebrow">Workspace · Accounts</span>
          <h1>QR login accounts</h1>
          <p className="muted">Create secure, password-free access for your customers.</p>
        </div>
        <div className="stats">
          <div className="stat"><span>{users.length}</span>QR accounts</div>
          <div className="stat"><span>{activeCount}</span>Active</div>
          <div className="stat"><span>{users.length - activeCount}</span>Disabled</div>
        </div>

        {isSuperAdmin && (
          <section className="customer-review-dashboard" aria-labelledby="customer-reviews-title">
            <div className="customer-review-dashboard-head">
              <div>
                <span className="eyebrow">Customer voice</span>
                <h2 id="customer-reviews-title">Ratings &amp; reviews</h2>
                <p className="muted">Recent feedback and rating trends from your customers.</p>
              </div>
              <span className="review-dashboard-badge"><ReviewSparkle /> Superadmin insights</span>
            </div>
            {reviewsError && <div className="alert alert-error">{reviewsError} <button className="link" onClick={() => {
              setReviewsError('')
              setReviewsLoading(true)
              api('/admin/reviews').then(setReviewSummary).catch((error) => setReviewsError(error.message)).finally(() => setReviewsLoading(false))
            }}>Retry</button></div>}
            {reviewsLoading && <div className="review-dashboard-loading"><div className="spinner" /></div>}
            {reviewSummary && (
              <div className="customer-review-dashboard-grid">
                <article className="rating-overview-panel">
                  <span className="rating-overview-label">Overall rating</span>
                  <div className="rating-overview-score">
                    <strong>{reviewSummary.averageRating.toFixed(1)}</strong>
                    <div>
                      <ReviewStars rating={reviewSummary.averageRating} />
                      <small>{reviewSummary.ratingCount} customer {reviewSummary.ratingCount === 1 ? 'rating' : 'ratings'}</small>
                    </div>
                  </div>
                  <div className="rating-distribution" aria-label="Rating breakdown">
                    {reviewSummary.ratingDistribution.map((band) => (
                      <div className="rating-distribution-row" key={band.rating}>
                        <span>{band.rating}<span aria-hidden="true">★</span></span>
                        <div className="rating-distribution-track">
                          <i style={{ width: `${reviewSummary.ratingCount ? (band.count / reviewSummary.ratingCount) * 100 : 0}%` }} />
                        </div>
                        <small>{band.count}</small>
                      </div>
                    ))}
                  </div>
                  <div className="review-overview-foot">
                    <span><strong>{reviewSummary.reviewCount}</strong> written reviews</span>
                    <span className="review-pulse"><i /> Live customer feedback</span>
                  </div>
                </article>

                <section className="recent-review-panel" aria-label="Recent customer reviews">
                  <div className="recent-review-panel-head">
                    <div><span className="eyebrow">Latest notes</span><h3>Customer reviews</h3></div>
                    <span className="review-count-pill">{reviewSummary.recentReviews.length} recent</span>
                  </div>
                  {reviewSummary.recentReviews.length === 0 ? (
                    <p className="review-empty-state">Ratings and comments will appear here when customers share feedback.</p>
                  ) : (
                    <div className="admin-review-list">
                      {reviewSummary.recentReviews.map((review) => (
                        <article className="admin-review-item" key={review.orderId}>
                          <div className="admin-review-avatar" aria-hidden="true">{review.customerName?.trim()?.charAt(0)?.toUpperCase() || 'C'}</div>
                          <div className="admin-review-content">
                            <div className="admin-review-byline">
                              <strong>{review.customerName || 'Customer'}</strong>
                              <span>Order #{review.orderId}</span>
                            </div>
                            <ReviewStars rating={review.rating} />
                            <p>{review.feedback || 'Shared a rating without a written comment.'}</p>
                            <time dateTime={review.updatedAt}>{formatDate(review.updatedAt)}</time>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}
          </section>
        )}

        <div className="grid">
          <CreateUserForm onCreated={onCreated} />

          <section className="card">
            <div className="section-head">
              <h2>QR login accounts</h2>
              <input className="search" placeholder="Search…" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>

            {actionError && <div className="alert alert-error">{actionError}</div>}
            {listError && <div className="alert alert-error">{listError} <button className="link" onClick={loadUsers}>Retry</button></div>}

            {loadingList ? (
              <div className="spinner" />
            ) : filtered.length === 0 ? (
              <p className="empty muted">{users.length === 0 ? 'No accounts yet. Create the first one.' : 'No accounts match your search.'}</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Status</th>
                      <th>QR issued</th>
                      <th>Last login</th>
                      <th aria-label="Actions" />
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((u) => (
                      <tr key={u.id} className={u.enabled ? '' : 'disabled-row'}>
                        <td>
                          <div className="user-cell">
                            <strong>{u.fullName}</strong>
                            <span className="muted small mono">@{u.username}</span>
                            {u.email && <span className="muted small">{u.email}</span>}
                          </div>
                        </td>
                        <td>
                          <span className={`badge ${u.enabled ? 'badge-green' : 'badge-gray'}`}>
                            {u.enabled ? 'Active' : 'Disabled'}
                          </span>
                        </td>
                        <td className="small">{formatDate(u.qrIssuedAt)}</td>
                        <td className="small">{formatDate(u.lastLoginAt)}</td>
                        <td>
                          <div className="row-actions">
                            <button className="btn btn-small btn-secondary" disabled={busyId === u.id} onClick={() => regenerate(u)}>New QR</button>
                            <button className="btn btn-small btn-secondary" disabled={busyId === u.id} onClick={() => toggleEnabled(u)}>
                              {u.enabled ? 'Disable' : 'Enable'}
                            </button>
                            <button className="btn btn-small btn-danger" disabled={busyId === u.id} onClick={() => remove(u)}>Delete</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </main>

      {confirmation && (
        <ConfirmationCard {...confirmation}
          onConfirm={() => {
            const action = confirmation.onConfirm
            setConfirmation(null)
            action()
          }}
          onClose={() => setConfirmation(null)} />
      )}
      {qrResult && <QrModal data={qrResult.data} title={qrResult.title} onClose={() => setQrResult(null)} />}
    </>
  )
}

function ReviewStars({ rating }) {
  const filled = Math.round(Number(rating) || 0)
  return <span className="admin-review-stars" aria-label={`${rating} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((star) => <span key={star} className={star <= filled ? 'filled' : ''} aria-hidden="true">★</span>)}
  </span>
}

function ReviewSparkle() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" />
    <path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z" />
  </svg>
}

function CreateUserForm({ onCreated }) {
  const [form, setForm] = useState(EMPTY_FORM)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const res = await api('/admin/users', {
        method: 'POST',
        body: { ...form, email: form.email.trim() || null },
      })
      setForm(EMPTY_FORM)
      onCreated(res)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card">
      <h2>Create QR login account</h2>
      <p className="muted small">A unique QR code is generated for the user. They sign in by scanning it — no password needed.</p>
      <form onSubmit={submit} className="form">
        <label>
          Full name
          <input value={form.fullName} onChange={set('fullName')} required maxLength={100} placeholder="Jane Doe" />
        </label>
        <label>
          Username
          <input value={form.username} onChange={set('username')} required minLength={3} maxLength={50}
            pattern="[A-Za-z0-9._\-]+" title="Letters, digits, '.', '_' or '-'" placeholder="jane.doe" />
        </label>
        <label>
          Email <span className="muted">(optional)</span>
          <input type="email" value={form.email} onChange={set('email')} maxLength={150} placeholder="jane@example.com" />
        </label>
        {error && <div className="alert alert-error">{error}</div>}
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Creating…' : 'Create account & QR code'}</button>
      </form>
    </section>
  )
}
