import { useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../auth.jsx'
import { useCartCount } from '../cart.js'

/** Shared signed-in layout with a compact mobile navigation dock. */
export default function Shell({ title, links, showCart = false, showMenuSearch = false }) {
  const { user, logout } = useAuth()
  const cartCount = useCartCount(user.id)
  const [actionsOpen, setActionsOpen] = useState(false)
  const [actionsClosing, setActionsClosing] = useState(false)
  const closeTimer = useRef(null)
  const [searchValue, setSearchValue] = useState('')
  const navigate = useNavigate()
  const location = useLocation()
  const isSearchPage = location.pathname === '/search'
  const isAdmin = user.role !== 'USER'
  const mainMobileLinks = isAdmin
    ? links.filter((link) => ['Orders', 'Menu', 'Ads'].includes(link.label))
    : links
  const extraMobileLinks = links.filter((link) => !mainMobileLinks.includes(link))
  const actionItems = [
    ...extraMobileLinks.map((link) => ({ ...link, kind: 'link' })),
    { to: null, label: 'Sign out', kind: 'logout' },
  ]

  const updateMenuSearch = setSearchValue

  const openActions = () => {
    if (actionsClosing) return
    window.clearTimeout(closeTimer.current)
    setActionsOpen(true)
  }

  const closeActions = () => {
    if (!actionsOpen || actionsClosing) return
    setActionsClosing(true)
    closeTimer.current = window.setTimeout(() => {
      setActionsOpen(false)
      setActionsClosing(false)
    }, 520)
  }

  return (
    <div className={`page ${isSearchPage ? 'search-mode' : ''}`}>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">QR</span>
          <div className="brand-copy">
            <strong>{title}</strong>
            <span>ORDER · TRACK · ENJOY</span>
          </div>
        </div>
        <nav className="nav" aria-label="Main">
          {links.map((link) => (
            <NavLink key={link.to} to={link.to} end={link.end}>{link.label}</NavLink>
          ))}
        </nav>
        <div className="topbar-right">
          {showCart && (
            <NavLink className="cart-nav-link" to="/orders"
              aria-label={`My orders, ${cartCount} ${cartCount === 1 ? 'item' : 'items'} in cart`}
              title="My orders">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 4h2l2.2 10.1a2 2 0 0 0 2 1.6h8.5a2 2 0 0 0 1.9-1.4L21 8H6" />
                <circle cx="10" cy="20" r="1" />
                <circle cx="18" cy="20" r="1" />
              </svg>
              <span className="cart-nav-count" aria-hidden="true">{cartCount}</span>
              <span className="sr-only">My orders</span>
            </NavLink>
          )}
          <span className="muted small">Signed in as <strong>{user.fullName}</strong></span>
          <button className="btn btn-ghost" onClick={logout}>Sign out</button>
        </div>
      </header>
      <div key={location.pathname} className="route-view">
        <Outlet context={{ mobileSearchQuery: showMenuSearch ? searchValue : '', onMenuSearchChange: updateMenuSearch }} />
      </div>

      <nav className="mobile-dock" aria-label="Mobile navigation">
        {mainMobileLinks.map((link) => (
          <NavLink key={link.to} to={link.to} end={link.end}>
            <MobileIcon label={link.label} />
            <span>{link.label}</span>
          </NavLink>
        ))}
      </nav>

      {showMenuSearch && (
        <button className="mobile-search-button" type="button" onClick={() => navigate('/search')}
          aria-label="Search the menu" title="Search the menu">
          <SearchIcon />
        </button>
      )}

      {extraMobileLinks.length > 0 && (
        <div className={`mobile-actions ${actionsOpen ? 'is-open' : ''} ${actionsClosing ? 'is-closing' : ''}`}>
          {actionsOpen && (
            <>
              <button className="mobile-actions-backdrop" aria-label="Close actions" onClick={closeActions} disabled={actionsClosing} />
              <div className="mobile-actions-menu" id="mobile-actions-menu" aria-hidden={actionsClosing} inert={actionsClosing || undefined}>
                {actionItems.map((item, index) => item.kind === 'link' ? (
                  <NavLink key={item.to} to={item.to} end={item.end} style={{ '--action-index': index, '--open-delay': `${(actionItems.length - index - 1) * 45}ms`, '--close-delay': `${(actionItems.length - index - 1) * 35}ms` }}
                    onClick={closeActions}>
                    <MobileIcon label={item.label} />{item.label}
                  </NavLink>
                ) : (
                  <button key="sign-out" type="button" style={{ '--action-index': index, '--open-delay': `${(actionItems.length - index - 1) * 45}ms`, '--close-delay': `${(actionItems.length - index - 1) * 35}ms` }}
                    onClick={() => { closeActions(); window.setTimeout(logout, 520) }}>
                    <MobileIcon label="Sign out" />Sign out
                  </button>
                ))}
              </div>
            </>
          )}
          <button className="mobile-actions-button" type="button" aria-expanded={actionsOpen && !actionsClosing}
            aria-controls="mobile-actions-menu" aria-label={actionsOpen ? 'Close more actions' : 'More actions'}
            disabled={actionsClosing}
            onClick={actionsOpen ? closeActions : openActions}>
            <span className="morph-window-tiles" aria-hidden="true">
              <i /><i /><i /><i />
            </span>
            <span className="morph-window-close" aria-hidden="true"><CloseIcon /></span>
          </button>
        </div>
      )}
    </div>
  )
}

function MobileIcon({ label }) {
  const key = label.toLowerCase()
  const paths = {
    menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
    profile: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0" /></>,
    contact: <><path d="M4 5.5h16v13H4z" /><path d="m5 7 7 5 7-5" /></>,
    orders: <><path d="M7 4h10v3H7zM6 6H4v15h16V6h-2" /><path d="M8 12h8M8 16h8" /></>,
    ads: <><path d="M4 10v4h4l8 4V6l-8 4H4z" /><path d="m8 14 2 6h3l-2-5M19 9l2-2M19 15l2 2" /></>,
    'order history': <><path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5" /><path d="M4 4v4.5h4.5M12 7v5l3 2" /></>,
    customers: <><circle cx="9" cy="8" r="3" /><path d="M3.5 20a5.5 5.5 0 0 1 11 0M16 5.5a3 3 0 0 1 0 5.8M17 15a5 5 0 0 1 3.5 4.8" /></>,
    'sales report': <><path d="M4 19V5M4 19h17" /><path d="m7 15 4-4 3 2 5-6" /></>,
    admins: <><circle cx="9" cy="8" r="3" /><path d="M3.5 20a5.5 5.5 0 0 1 11 0M17 8h4M19 6v4" /></>,
    'sign out': <><path d="M10 4H5v16h5M14 8l4 4-4 4M8 12h10" /></>,
  }
  return <svg className="mobile-link-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[key] ?? paths.menu}</svg>
}

function SearchIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></svg>
}
function CloseIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
}
