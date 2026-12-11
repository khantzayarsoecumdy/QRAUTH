import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useOutletContext } from 'react-router'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { useCart } from '../cart.js'
import AdvertisementSlider from '../components/AdvertisementSlider.jsx'
import { formatPrice } from '../format.js'
import ItemThumb from '../components/ItemThumb.jsx'
import ProductCustomizer from '../components/ProductCustomizer.jsx'
import { usePolling } from '../orders.jsx'

export default function MenuPage() {
  const { user } = useAuth()
  const location = useLocation()
  const { mobileSearchQuery, onMenuSearchChange } = useOutletContext()
  const cart = useCart(user.id)
  const { retain } = cart
  const [menu, setMenu] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [category, setCategory] = useState('all')
  const [customizing, setCustomizing] = useState(null)
  const scrolledSearchItem = useRef(null)

  const loadMenu = useCallback(async () => {
    setLoadError('')
    try {
      const currentMenu = await api('/menu')
      setMenu(currentMenu)
      return currentMenu
    } catch (e) {
      setLoadError(e.message)
      return null
    }
  }, [])

  useEffect(() => {
    loadMenu()
  }, [loadMenu])

  usePolling(loadMenu, 30_000)

  useEffect(() => {
    const itemId = location.state?.searchItemId
    if (!menu || !itemId || scrolledSearchItem.current === itemId) return
    scrolledSearchItem.current = itemId
    setCategory('all')
    onMenuSearchChange('')
    window.setTimeout(() => {
      document.getElementById(`menu-item-${itemId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 100)
  }, [menu, location.state, onMenuSearchChange])

  useEffect(() => {
    const navigateToItem = (event) => {
      setCategory('all')
      onMenuSearchChange('')
      const itemId = event.detail
      window.setTimeout(() => {
        const target = document.getElementById(`menu-item-${itemId}`)
        if (!target) return
        target.scrollIntoView({ behavior: 'smooth', block: 'center' })
        target.classList.add('ad-highlight')
        window.setTimeout(() => target.classList.remove('ad-highlight'), 1800)
      }, 80)
    }
    window.addEventListener('menu:navigate-item', navigateToItem)
    return () => window.removeEventListener('menu:navigate-item', navigateToItem)
  }, [onMenuSearchChange])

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
    const q = mobileSearchQuery.trim().toLowerCase()
    return (menu ?? [])
      .filter((c) => activeCategory === 'all' || c.id === activeCategory)
      .map((c) => ({
        ...c,
        items: c.items.filter((item) => !q
          || item.name.toLowerCase().includes(q)
          || item.description?.toLowerCase().includes(q)),
      }))
      .filter((c) => c.items.length > 0)
  }, [menu, activeCategory, mobileSearchQuery])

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
  const openCustomizer = (item) => setCustomizing({ item })

  return (
    <main className="container">
      <AdvertisementSlider />
      <section aria-label="Menu">
          <div className="menu-head">
            <div>
              <h1>Menu</h1>
              <p className="muted">Hi {firstName}, what would you like today?</p>
            </div>
            <input className="search" type="search" placeholder="Search the menu…" aria-label="Search the menu"
              value={mobileSearchQuery} onChange={(e) => onMenuSearchChange(e.target.value)} />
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
            <div key={section.id} id={`menu-category-${section.id}`} className="menu-section">
              <h2>{section.name}</h2>
              <div className="food-grid">
                {section.items.map((item) => (
                  <FoodCard key={item.id} item={item} onOpen={(event) => openCustomizer(item, event)} />
                ))}
              </div>
            </div>
          ))}
      </section>
      {customizing && <ProductCustomizer item={customizing.item}
        onClose={() => setCustomizing(null)}
        onAdd={({ selectedOptionIds, quantity, note }) => cart.addConfiguration(customizing.item.id, selectedOptionIds, note, quantity)} />}
    </main>
  )
}

function FoodCard({ item, onOpen }) {
  const discounted = item.discountActive
  return (
    <article id={`menu-item-${item.id}`} className={`food-card ${item.available ? '' : 'sold-out'}`}>
      <div className="product-card-open" role="button" tabIndex={item.available ? 0 : -1}
        onClick={item.available ? onOpen : undefined}
        onKeyDown={(event) => {
          if (item.available && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); onOpen() }
        }} aria-disabled={!item.available} aria-label={`Customize ${item.name}`}>
        <ItemThumb item={item} />
      <div className="food-body">
        <div className="food-title">
          <h3>{item.name}</h3>
          <span className="price-stack">
            {discounted && <del className="price-original">{formatPrice(item.price)}</del>}
            <strong className="price">{formatPrice(item.finalPrice)}</strong>
            {discounted && <span className="badge badge-discount">{item.discountPercent}% off</span>}
          </span>
        </div>
        {item.description && <p className="muted small">{item.description}</p>}
      </div>
      </div>
      <div className="food-actions">
        {!item.available ? <span className="badge badge-gray">Sold out</span>
          : <button type="button" className="btn btn-small btn-success" onClick={onOpen}>Customize · Add</button>}
      </div>
    </article>
  )
}
