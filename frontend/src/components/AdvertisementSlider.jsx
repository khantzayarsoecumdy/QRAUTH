import { useEffect, useRef, useState } from 'react'
import { api, assetUrl } from '../api.js'

export default function AdvertisementSlider() {
  const [advertisements, setAdvertisements] = useState(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const [interacting, setInteracting] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [reload, setReload] = useState(0)
  const pointerStart = useRef(null)
  const suppressClick = useRef(false)

  useEffect(() => {
    let cancelled = false
    api('/advertisements')
      .then((items) => {
        if (cancelled) return
        setAdvertisements(items)
        setActiveIndex(0)
        setLoadError('')
      })
      .catch((error) => {
        if (cancelled) return
        setLoadError(error.message)
      })
    return () => { cancelled = true }
  }, [reload])

  useEffect(() => {
    if (interacting || !advertisements || advertisements.length < 2) return undefined
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    const timer = window.setInterval(() => {
      setActiveIndex((index) => (index + 1) % advertisements.length)
    }, 6500)
    return () => window.clearInterval(timer)
  }, [advertisements, interacting])

  if (loadError) {
    return (
      <div className="alert alert-error ad-load-error">
        Advertisements could not be loaded. {loadError}
        <button type="button" className="link" onClick={() => setReload((value) => value + 1)}>Retry</button>
      </div>
    )
  }
  if (!advertisements?.length) return null

  const current = advertisements[activeIndex]
  const goToMenuItem = (event) => {
    if (!current.menuItemId) return
    event.preventDefault()
    history.replaceState(null, '', `#menu-item-${current.menuItemId}`)
    window.dispatchEvent(new CustomEvent('menu:navigate-item', { detail: current.menuItemId }))
  }
  const changeSlide = (direction) => setActiveIndex((index) =>
    (index + direction + advertisements.length) % advertisements.length)
  const startPointer = (event) => {
    if (advertisements.length < 2 || !event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return
    pointerStart.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
    suppressClick.current = false
    setInteracting(true)
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }
  const finishPointer = (event, cancelled = false) => {
    const start = pointerStart.current
    if (!start || start.id !== event.pointerId) return
    pointerStart.current = null
    setInteracting(false)
    if (cancelled || advertisements.length < 2) return

    const deltaX = event.clientX - start.x
    const deltaY = event.clientY - start.y
    const threshold = Math.max(44, event.currentTarget.clientWidth * 0.12)
    if (Math.abs(deltaX) >= threshold && Math.abs(deltaX) > Math.abs(deltaY) * 1.15) {
      suppressClick.current = true
      changeSlide(deltaX < 0 ? 1 : -1)
      window.setTimeout(() => { suppressClick.current = false }, 0)
    }
  }
  const cancelDraggedClick = (event) => {
    if (!suppressClick.current) return
    suppressClick.current = false
    event.preventDefault()
    event.stopPropagation()
  }
  const content = (
    <img className="ad-slide-image" src={assetUrl(current.imageUrl)} alt={current.title} draggable="false" />
  )

  return (
    <section className="ad-carousel" aria-label="Featured offers" aria-roledescription="carousel">
      {current.menuItemId
        ? <a className="ad-slide" href={`#menu-item-${current.menuItemId}`} onClickCapture={cancelDraggedClick} onClick={goToMenuItem}
            onPointerDown={startPointer} onPointerUp={finishPointer} onPointerCancel={(event) => finishPointer(event, true)}>{content}</a>
        : current.linkUrl
        ? <a className="ad-slide" href={current.linkUrl} target="_blank" rel="noopener noreferrer" onClickCapture={cancelDraggedClick}
            onPointerDown={startPointer} onPointerUp={finishPointer} onPointerCancel={(event) => finishPointer(event, true)}>{content}</a>
        : <div className="ad-slide" onPointerDown={startPointer} onPointerUp={finishPointer}
            onPointerCancel={(event) => finishPointer(event, true)}>{content}</div>}
      {advertisements.length > 1 && (
        <div className="ad-controls">
          <div className="ad-dots" aria-label="Choose a slide">
            {advertisements.map((advertisement, index) => (
              <button type="button" key={advertisement.id}
                className={`ad-dot ${index === activeIndex ? 'active' : ''}`}
                aria-label={`Show slide ${index + 1}: ${advertisement.title}`}
                aria-current={index === activeIndex ? 'true' : undefined}
                onClick={() => setActiveIndex(index)} />
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
