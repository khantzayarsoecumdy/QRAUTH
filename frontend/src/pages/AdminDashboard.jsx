import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { formatDate } from '../format.js'
import QrModal from '../components/QrModal.jsx'

const EMPTY_FORM = { fullName: '', username: '', email: '' }

export default function AdminDashboard() {
  const { user, logout } = useAuth()
  const [users, setUsers] = useState([])
  const [loadingList, setLoadingList] = useState(true)
  const [listError, setListError] = useState('')
  const [query, setQuery] = useState('')
  const [qrResult, setQrResult] = useState(null) // { data, title }
  const [busyId, setBusyId] = useState(null)
  const [actionError, setActionError] = useState('')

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
    if (!window.confirm(`Generate a new QR code for ${u.fullName}?\n\nThe current QR code will stop working and the user will be signed out everywhere.`)) return
    runAction(u.id, async () => {
      const res = await api(`/admin/users/${u.id}/regenerate-qr`, { method: 'POST' })
      replaceUser(res.user)
      setQrResult({ data: res, title: 'New QR code generated' })
    })
  }

  const toggleEnabled = (u) => {
    runAction(u.id, async () => {
      replaceUser(await api(`/admin/users/${u.id}/status`, { method: 'PATCH', body: { enabled: !u.enabled } }))
    })
  }

  const remove = (u) => {
    if (!window.confirm(`Delete the account of ${u.fullName} (@${u.username})? This cannot be undone.`)) return
    runAction(u.id, async () => {
      await api(`/admin/users/${u.id}`, { method: 'DELETE' })
      setUsers((list) => list.filter((x) => x.id !== u.id))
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

  return (
    <div className="page">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">QR</span>
          <strong>QR Login Admin</strong>
        </div>
        <div className="topbar-right">
          <span className="muted small">Signed in as <strong>{user.fullName}</strong></span>
          <button className="btn btn-ghost" onClick={logout}>Sign out</button>
        </div>
      </header>

      <main className="container">
        <div className="stats">
          <div className="stat"><span>{users.length}</span>QR accounts</div>
          <div className="stat"><span>{activeCount}</span>Active</div>
          <div className="stat"><span>{users.length - activeCount}</span>Disabled</div>
        </div>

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

      {qrResult && <QrModal data={qrResult.data} title={qrResult.title} onClose={() => setQrResult(null)} />}
    </div>
  )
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
