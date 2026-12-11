import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router'
import { api } from '../api.js'
import { formatPrice } from '../format.js'
import ItemThumb from '../components/ItemThumb.jsx'

export default function SearchPage() {
  const { mobileSearchQuery, onMenuSearchChange } = useOutletContext()
  const [categories, setCategories] = useState(null)
  const [highlights, setHighlights] = useState(null)
  const [error, setError] = useState('')
  const [highlightsError, setHighlightsError] = useState('')
  const navigate = useNavigate()
  const query = mobileSearchQuery.trim().toLowerCase()

  useEffect(() => {
    api('/menu').then(setCategories).catch((loadError) => setError(loadError.message))
    api('/menu/highlights').then(setHighlights).catch((loadError) => setHighlightsError(loadError.message))
  }, [])

  const results = useMemo(() => {
    if (!query) return []
    return (categories ?? []).flatMap((category) => category.items
      .filter((item) => item.name.toLowerCase().includes(query)
        || item.description?.toLowerCase().includes(query))
      .map((item) => ({ ...item, categoryName: category.name })))
  }, [categories, query])

  const viewItem = (menuItemId) => {
    onMenuSearchChange('')
    navigate('/', { state: { searchItemId: menuItemId } })
  }

  return (
    <main className="container search-page">
      <div className="search-page-field">
        <button className="search-back-button" type="button" aria-label="Back to menu"
          onClick={() => { onMenuSearchChange(''); navigate('/') }}>
          <BackIcon />
        </button>
        <input autoFocus type="search" value={mobileSearchQuery}
          onChange={(event) => onMenuSearchChange(event.target.value)}
          placeholder="Search the menu…" aria-label="Search menu items" />
        <SearchIcon />
      </div>

      {error && <div className="alert alert-error">Menu items could not be loaded. {error}</div>}
      {!categories && !error && <div className="spinner" />}

      <section className="search-section top-sales-section" aria-labelledby="top-sales-title">
        <div className="search-section-heading">
          <div>
            <p className="eyebrow">Customer favorites</p>
            <h1 id="top-sales-title">Top 3 sales</h1>
          </div>
          {highlights?.topSales?.length > 0 && <span className="muted small">Based on paid orders</span>}
        </div>
        {highlightsError && <p className="muted small">Sales highlights are unavailable right now.</p>}
        {!highlights && !highlightsError && <div className="spinner" />}
        {highlights && highlights.topSales.length === 0 && (
          <p className="muted">Popular dishes will show here after the first paid orders.</p>
        )}
        {highlights?.topSales?.length > 0 && (
          <div className="top-sales-list">
            {highlights.topSales.map((item, index) => (
              <button className="top-sale-item" key={item.menuItemId} type="button"
                onClick={() => viewItem(item.menuItemId)} aria-label={`View ${item.name} on the menu`}>
                <span className="top-sale-rank">{String(index + 1).padStart(2, '0')}</span>
                <ItemThumb item={{ id: item.menuItemId, name: item.name, imageUrl: item.imageUrl }} />
                <span className="top-sale-info">
                  <strong>{item.name}</strong>
                  <small>{item.unitsSold} sold · {formatPrice(item.price)}</small>
                </span>
                <span className="top-sale-arrow" aria-hidden="true">›</span>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="search-section reviews-section" aria-labelledby="reviews-title">
        <div className="search-section-heading">
          <div>
            <p className="eyebrow">From our customers</p>
            <h2 id="reviews-title">Ratings &amp; reviews</h2>
          </div>
          {highlights && (
            <div className="rating-summary" aria-label={`${highlights.averageRating} out of 5 from ${highlights.ratingCount} ratings`}>
              <span className="rating-stars" aria-hidden="true">★★★★★</span>
              <strong>{highlights.averageRating.toFixed(1)}</strong>
              <small>{highlights.ratingCount} {highlights.ratingCount === 1 ? 'rating' : 'ratings'}</small>
            </div>
          )}
        </div>
        {!highlights && (
          <p className="muted">{highlightsError ? 'Customer ratings and reviews are unavailable right now.' : 'Loading customer ratings and reviews…'}</p>
        )}
        {highlights?.reviews?.length > 0 ? (
          <div className="customer-reviews">
            {highlights.reviews.map((review, index) => (
              <article className="customer-review" key={`${review.createdAt}-${index}`}>
                <div className="customer-review-head">
                  <span className="rating-stars" aria-label={`${review.rating} out of 5 stars`}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</span>
                  <time dateTime={review.createdAt}>{formatReviewDate(review.createdAt)}</time>
                </div>
                <p>{review.feedback}</p>
                <small className="muted">Verified customer</small>
              </article>
            ))}
          </div>
        ) : highlights && (
          <p className="muted">Customer reviews will appear here after orders are rated.</p>
        )}
      </section>

      {query && (
        <section className="search-section search-matches" aria-labelledby="search-results-title">
          <div className="search-section-heading">
            <h2 id="search-results-title">Results for “{mobileSearchQuery.trim()}”</h2>
            {categories && <span className="muted small">{results.length} found</span>}
          </div>
          {!categories && !error && <div className="spinner" />}
          {categories && results.length === 0 && <p className="muted">No menu items match your search.</p>}
          {results.length > 0 && (
            <div className="search-result-list" aria-live="polite">
              {results.map((item) => (
                <article className="search-result-row" key={item.id}>
                  <ItemThumb item={item} />
                  <div className="search-result-copy">
                    <small className="muted">{item.categoryName}</small>
                    <strong>{item.name}</strong>
                    {item.description && <span className="muted small">{item.description}</span>}
                  </div>
                  <strong className="search-result-price">{formatPrice(item.finalPrice)}</strong>
                  <button type="button" className="link search-result-link" onClick={() => viewItem(item.id)}>View on menu</button>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </main>
  )
}

function formatReviewDate(value) {
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value))
}

function BackIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6M9 12h11" /></svg>
}

function SearchIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></svg>
}
