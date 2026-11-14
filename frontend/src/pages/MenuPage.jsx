import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { useCart } from '../cart.js'
import { formatPrice } from '../format.js'
import ItemThumb from '../components/ItemThumb.jsx'
import Stepper from '../components/Stepper.jsx'

export default function MenuPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const cart = useCart(user.id)
  const { retain } = cart
  const [menu, setMenu] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [category, setCategory] = useState('all')
  const [query, setQuery] = useState('')
  const [note, setNote] = useState('')
  const [placing, setPlacing] = useState(false)
  const [orderError, setOrderError] = useState('')
  const cartRef = useRef(null)

  const loadMenu = useCallback(async () => {
    setLoadError('')
    try {
      setMenu(await api('/menu'))
    } catch (e) {
      setLoadError(e.message)
    }
  }, [])

  useEffect(() => {
    loadMenu()
  }, [loadMenu])

  const itemsById = useMemo(
    () => new Map((menu ?? []).flatMap((c) => c.items.map((item) => [item.id, item]))),
    [menu],
  )

  // Forget cart entries for items that have been removed from the menu.
  useEffect(() => {
    if (menu) retain((id) => itemsById.has(id))
  }, [menu, itemsById, retain])

  const categories = (menu ?? []).filter((c) => c.items.length > 0)
  const activeCategory = categories.some((c) => c.id === category) ? category : 'all'

  const sections = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (menu ?? [])
      .filter((c) => activeCategory === 'all' || c.id === activeCategory)
      .map((c) => ({
        ...c,
        items: c.items.filter((item) => !q
          || item.name.toLowerCase().includes(q)
          || item.description?.toLowerCase().includes(q)),
      }))
      .filter((c) => c.items.length > 0)
  }, [menu, activeCategory, query])

  const cartLines = Object.entries(cart.lines)
    .map(([id, qty]) => ({ item: itemsById.get(Number(id)), qty }))
    .filter((line) => line.item)
  const orderable = cartLines.filter((line) => line.item.available)
  const soldOutInCart = cartLines.length - orderable.length
  const itemCount = orderable.reduce((n, line) => n + line.qty, 0)
  const total = orderable.reduce((sum, line) => sum + Number(line.item.price) * line.qty, 0)

  const placeOrder = async () => {
    setOrderError('')
    setPlacing(true)
    try {
      const order = await api('/orders', {
        method: 'POST',
        body: {
          items: orderable.map((line) => ({ menuItemId: line.item.id, quantity: line.qty })),
          note: note.trim() || null,
        },
      })
      cart.clear()
      navigate('/orders', { state: { placedOrderId: order.id } })
    } catch (e) {
      setOrderError(e.message)
      setPlacing(false)
      if (e.status === 409) loadMenu() // something sold out or was removed: show the current menu
    }
  }

  if (!menu) {
    return (
      <main className="container">
        {loadError
          ? <div className="alert alert-error">{loadError} <button className="link" onClick={loadMenu}>Retry</button></div>
          : <div className="spinner" />}
      </main>
    )
  }

  const firstName = user.fullName.split(/\s+/)[0]

  return (
    <main className={`container ${itemCount > 0 ? 'has-fab' : ''}`}>
      <div className="order-layout">
        <section aria-label="Menu">
          <div className="menu-head">
            <div>
              <h1>Menu</h1>
              <p className="muted">Hi {firstName}, what would you like today?</p>
            </div>
            <input className="search" type="search" placeholder="Search the menu…" aria-label="Search the menu"
              value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>

          {categories.length > 1 && (
            <div className="chips">
              <button type="button" className={`chip ${activeCategory === 'all' ? 'active' : ''}`}
                aria-pressed={activeCategory === 'all'} onClick={() => setCategory('all')}>All</button>
              {categories.map((c) => (
                <button type="button" key={c.id} className={`chip ${activeCategory === c.id ? 'active' : ''}`}
                  aria-pressed={activeCategory === c.id} onClick={() => setCategory(c.id)}>{c.name}</button>
              ))}
            </div>
          )}

          {loadError && <div className="alert alert-error">{loadError}</div>}

          {sections.length === 0 ? (
            <p className="empty muted">
              {categories.length === 0 ? 'The menu is empty right now. Please check back soon.' : 'Nothing on the menu matches your search.'}
            </p>
          ) : sections.map((section) => (
            <div key={section.id} className="menu-section">
              <h2>{section.name}</h2>
              <div className="food-grid">
                {section.items.map((item) => (
                  <FoodCard key={item.id} item={item} qty={cart.lines[item.id] || 0}
                    onAdd={() => cart.add(item.id)} onChange={(qty) => cart.setQty(item.id, qty)} />
                ))}
              </div>
            </div>
          ))}
        </section>

        <aside className="card cart" ref={cartRef} aria-label="Your order">
          <h2>Your order</h2>
          {cartLines.length === 0 ? (
            <p className="muted small">Your cart is empty. Tap <strong>Add</strong> on anything you like.</p>
          ) : (
            <>
              <ul className="cart-lines">
                {cartLines.map(({ item, qty }) => (
                  <li key={item.id} className={item.available ? '' : 'sold-out'}>
                    <div className="cart-line-row">
                      <strong>{item.name}</strong>
                      <span>{item.available ? formatPrice(Number(item.price) * qty) : '—'}</span>
                    </div>
                    <div className="cart-line-row">
                      <span className="muted small">{item.available ? `${formatPrice(item.price)} each` : 'Sold out'}</span>
                      {item.available
                        ? <Stepper value={qty} label={item.name} onChange={(q) => cart.setQty(item.id, q)} />
                        : <button type="button" className="btn btn-small btn-ghost" onClick={() => cart.setQty(item.id, 0)}>Remove</button>}
                    </div>
                  </li>
                ))}
              </ul>

              <label className="note-field">
                Note for the kitchen <span className="muted">(optional)</span>
                <textarea rows={2} maxLength={300} placeholder="e.g. no onions, extra spicy" value={note}
                  onChange={(e) => setNote(e.target.value)} />
              </label>

              <div className="cart-total">
                <span>Total</span>
                <strong>{formatPrice(total)}</strong>
              </div>

              {soldOutInCart > 0 && <div className="alert alert-warning">Remove the sold-out items to place your order.</div>}
              {orderError && <div className="alert alert-error">{orderError}</div>}

              <div className="cart-actions">
                <button type="button" className="btn btn-primary btn-block" onClick={placeOrder}
                  disabled={placing || itemCount === 0 || soldOutInCart > 0}>
                  {placing ? 'Placing order…' : 'Place order'}
                </button>
                <button type="button" className="btn btn-ghost btn-block" onClick={cart.clear} disabled={placing}>Clear cart</button>
              </div>
            </>
          )}
        </aside>
      </div>

      {itemCount > 0 && (
        <button type="button" className="btn btn-primary cart-fab"
          onClick={() => cartRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
          <span>View order · {itemCount} {itemCount === 1 ? 'item' : 'items'}</span>
          <span>{formatPrice(total)}</span>
        </button>
      )}
    </main>
  )
}

function FoodCard({ item, qty, onAdd, onChange }) {
  return (
    <article className={`food-card ${item.available ? '' : 'sold-out'}`}>
      <ItemThumb item={item} />
      <div className="food-body">
        <div className="food-title">
          <h3>{item.name}</h3>
          <span className="price">{formatPrice(item.price)}</span>
        </div>
        {item.description && <p className="muted small">{item.description}</p>}
        <div className="food-actions">
          {!item.available ? (
            <span className="badge badge-gray">Sold out</span>
          ) : qty > 0 ? (
            <Stepper value={qty} label={item.name} onChange={onChange} />
          ) : (
            <button type="button" className="btn btn-small btn-primary" onClick={onAdd}>Add</button>
          )}
        </div>
      </div>
    </article>
  )
}
