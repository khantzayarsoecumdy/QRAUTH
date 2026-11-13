import { useAuth } from '../auth.jsx'
import { formatDate, initials } from '../format.js'

export default function UserHome() {
  const { user, logout } = useAuth()

  return (
    <div className="center-screen">
      <div className="card profile-card">
        <div className="avatar">{initials(user.fullName)}</div>
        <h1>Hello, {user.fullName}!</h1>
        <p className="muted">You are signed in with your QR code.</p>

        <dl className="details">
          <dt>Username</dt>
          <dd className="mono">{user.username}</dd>
          <dt>Email</dt>
          <dd>{user.email || '—'}</dd>
          <dt>Signed in</dt>
          <dd>{formatDate(user.lastLoginAt)}</dd>
          <dt>Account created</dt>
          <dd>{formatDate(user.createdAt)}</dd>
        </dl>

        <button className="btn btn-secondary btn-block" onClick={logout}>Sign out</button>
      </div>
    </div>
  )
}
