import { lazy, Suspense, useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { api } from '../api.js'
import { homeFor, useAuth } from '../auth.jsx'

// The scanner library is large; load it only on the login screen.
const QrScanner = lazy(() => import('../components/QrScanner.jsx'))

export default function LoginPage() {
  const { user, loading, completeLogin } = useAuth()
  const navigate = useNavigate()
  const [tab, setTab] = useState('qr')

  if (loading) return <div className="center-screen"><div className="spinner" /></div>
  if (user) return <Navigate to={homeFor(user)} replace />

  const onLoggedIn = (res) => {
    completeLogin(res)
    navigate(homeFor(res.user), { replace: true })
  }

  return (
    <div className="center-screen">
      <div className="card login-card">
        <div className="brand">
          <span className="brand-mark">QR</span>
          <div className="brand-copy login-brand-copy">
            <span>QR FOOD · ORDERING</span>
            <h1>Welcome</h1>
            <p className="muted">Sign in to continue</p>
          </div>
        </div>

        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'qr'} className={tab === 'qr' ? 'active' : ''} onClick={() => setTab('qr')}>
            Scan QR code
          </button>
          <button role="tab" aria-selected={tab === 'admin'} className={tab === 'admin' ? 'active' : ''} onClick={() => setTab('admin')}>
            Admin login
          </button>
        </div>

        {tab === 'qr' ? <QrLogin onLoggedIn={onLoggedIn} /> : <AdminLogin onLoggedIn={onLoggedIn} />}
      </div>
    </div>
  )
}

function QrLogin({ onLoggedIn }) {
  const [status, setStatus] = useState(null)

  const handleScan = async (qrCode) => {
    setStatus({ type: 'info', message: 'QR code detected. Signing you in…' })
    try {
      onLoggedIn(await api('/auth/qr-login', { method: 'POST', body: { qrCode } }))
    } catch (e) {
      setStatus({ type: 'error', message: e.message })
    }
  }

  return (
    <div>
      <p className="muted small">Show the QR code you received from your administrator to the camera, or upload a photo of it.</p>
      <Suspense fallback={<div className="spinner" />}>
        <QrScanner onScan={handleScan} />
      </Suspense>
      {status && <div className={`alert alert-${status.type}`}>{status.message}</div>}
    </div>
  )
}

function AdminLogin({ onLoggedIn }) {
  const [form, setForm] = useState({ username: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      onLoggedIn(await api('/auth/login', { method: 'POST', body: form }))
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="form">
      <label>
        Username
        <input autoComplete="username" value={form.username} required autoFocus
          onChange={(e) => setForm({ ...form, username: e.target.value })} />
      </label>
      <label>
        Password
        <input type="password" autoComplete="current-password" value={form.password} required
          onChange={(e) => setForm({ ...form, password: e.target.value })} />
      </label>
      {error && <div className="alert alert-error">{error}</div>}
      <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </form>
  )
}
