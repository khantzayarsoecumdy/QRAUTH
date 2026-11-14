import { NavLink, Outlet } from 'react-router'
import { useAuth } from '../auth.jsx'

/** Top bar with navigation for signed-in pages. */
export default function Shell({ title, links }) {
  const { user, logout } = useAuth()

  return (
    <div className="page">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">QR</span>
          <strong>{title}</strong>
        </div>
        <nav className="nav" aria-label="Main">
          {links.map((link) => (
            <NavLink key={link.to} to={link.to} end={link.end}>{link.label}</NavLink>
          ))}
        </nav>
        <div className="topbar-right">
          <span className="muted small">Signed in as <strong>{user.fullName}</strong></span>
          <button className="btn btn-ghost" onClick={logout}>Sign out</button>
        </div>
      </header>
      <Outlet />
    </div>
  )
}
