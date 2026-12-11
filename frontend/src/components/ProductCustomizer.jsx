import { useLayoutEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import ItemThumb from './ItemThumb.jsx'
import { formatPrice } from '../format.js'

export default function ProductCustomizer({ item, onClose, onAdd, preview = false }) {
  const groups = (item.optionGroups ?? []).filter((group) => group.active !== false)
  const [selected, setSelected] = useState(() => Object.fromEntries(groups.map((group) => [
    group.id,
    group.options.filter((option) => option.available !== false && option.defaultSelected).map((option) => option.id),
  ])))
  const [quantity, setQuantity] = useState(1)
  const [note, setNote] = useState('')
  useLayoutEffect(() => {
    const scrollY = window.scrollY
    const body = document.body
    const previousStyles = {
      overflow: body.style.overflow,
      position: body.style.position,
      top: body.style.top,
      width: body.style.width,
    }
    const lockMobileScroll = window.matchMedia('(max-width: 600px)').matches
    if (lockMobileScroll) {
      body.style.position = 'fixed'
      body.style.top = `-${scrollY}px`
      body.style.width = '100%'
    }
    body.style.overflow = 'hidden'
    return () => {
      body.style.overflow = previousStyles.overflow
      body.style.position = previousStyles.position
      body.style.top = previousStyles.top
      body.style.width = previousStyles.width
      if (lockMobileScroll) window.scrollTo(0, scrollY)
    }
  }, [])

  const selectedOptions = useMemo(() => groups.flatMap((group) => group.options.filter((option) =>
    (selected[group.id] ?? []).includes(option.id))), [groups, selected])
  const unitPrice = Number(item.finalPrice ?? item.price)
    + selectedOptions.reduce((total, option) => total + Number(option.additionalPrice), 0)
  const errors = groups.flatMap((group) => {
    const count = (selected[group.id] ?? []).length
    if (count < group.minSelections) return [`Choose at least ${group.minSelections} for ${group.name}.`]
    if (group.maxSelections != null && count > group.maxSelections) return [`Choose no more than ${group.maxSelections} for ${group.name}.`]
    return []
  })

  const toggle = (group, optionId) => {
    setSelected((current) => {
      const values = current[group.id] ?? []
      if (group.selectionType === 'SINGLE') {
        return { ...current, [group.id]: values.includes(optionId) ? values : [optionId] }
      }
      if (values.includes(optionId)) return { ...current, [group.id]: values.filter((id) => id !== optionId) }
      if (group.maxSelections != null && values.length >= group.maxSelections) return current
      return { ...current, [group.id]: [...values, optionId] }
    })
  }

  const add = () => {
    if (errors.length || !item.available) return
    onAdd?.({
      selectedOptionIds: selectedOptions.map((option) => option.id).sort((a, b) => a - b),
      quantity,
      note: note.trim(),
    })
    if (!preview) onClose()
  }

  return createPortal((
    <div className="modal-backdrop product-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose?.()}>
      <section className="modal product-modal"
        role="dialog" aria-modal="true" aria-labelledby="product-modal-title">
        <button type="button" className="product-modal-close" onClick={onClose} aria-label="Close product details">×</button>
        <div className="product-modal-image"><ItemThumb item={item} /></div>
        <div className="product-modal-body">
          <div className="product-modal-heading">
            <div><h2 id="product-modal-title">{item.name}</h2>{item.description && <p className="muted">{item.description}</p>}</div>
            <strong>{formatPrice(item.finalPrice ?? item.price)}</strong>
          </div>
          {groups.map((group) => {
            const selectedIds = selected[group.id] ?? []
            const inputType = group.selectionType === 'SINGLE' ? 'radio' : 'checkbox'
            return (
              <fieldset className="modifier-group" key={group.id}>
                <legend>
                  <span>{group.name}</span>
                  <small>{group.minSelections > 1 ? `Choose ${group.minSelections} or more`
                    : group.required || group.minSelections > 0 ? 'Required' : 'Optional'}
                    {group.maxSelections != null ? ` · choose up to ${group.maxSelections}` : ''}</small>
                </legend>
                <div className="modifier-options">
                  {inputType === 'radio' && group.minSelections === 0 && (
                    <label className={`modifier-option ${selectedIds.length === 0 ? 'selected' : ''}`}>
                      <input type="radio" name={`modifier-${group.id}`} checked={selectedIds.length === 0}
                        onChange={() => setSelected((current) => ({ ...current, [group.id]: [] }))} />
                      <span>No preference</span><strong>Included</strong>
                    </label>
                  )}
                  {group.options.filter((option) => option.available !== false).map((option) => (
                    <label className={`modifier-option ${selectedIds.includes(option.id) ? 'selected' : ''}`} key={option.id}>
                      <input type={inputType} name={`modifier-${group.id}`} checked={selectedIds.includes(option.id)}
                        disabled={inputType === 'checkbox' && group.maxSelections != null
                          && selectedIds.length >= group.maxSelections && !selectedIds.includes(option.id)}
                        onChange={() => toggle(group, option.id)} />
                      <span>{option.name}</span>
                      <strong>{Number(option.additionalPrice) > 0 ? `+ ${formatPrice(option.additionalPrice)}` : 'Included'}</strong>
                    </label>
                  ))}
                  {group.options.every((option) => option.available === false) && <p className="muted small">No available options right now.</p>}
                </div>
              </fieldset>
            )
          })}
          <label className="product-note">Note for the kitchen <span className="muted small">(optional)</span>
            <textarea rows={2} maxLength={300} value={note} onChange={(event) => setNote(event.target.value)}
              placeholder="Any special instructions?" />
          </label>
          <div className="product-modal-bottom">
            <div className="product-quantity" aria-label="Quantity">
              <button type="button" aria-label="Decrease quantity" disabled={quantity <= 1}
                onClick={() => setQuantity((value) => Math.max(1, value - 1))}>−</button>
              <span>{quantity}</span>
              <button type="button" aria-label="Increase quantity" disabled={quantity >= 50}
                onClick={() => setQuantity((value) => Math.min(50, value + 1))}>+</button>
            </div>
            <div className="product-modal-total"><small>{formatPrice(unitPrice)} each</small><strong>{formatPrice(unitPrice * quantity)}</strong></div>
          </div>
          {errors.length > 0 && <div className="alert alert-warning" role="status">{errors.join(' ')}</div>}
        </div>
        <footer className="product-modal-footer">
          <button type="button" className="btn btn-success" onClick={add} disabled={errors.length > 0 || !item.available}>
            {preview ? 'Preview only' : !item.available ? 'Sold out' : `Add to basket · ${formatPrice(unitPrice * quantity)}`}
          </button>
        </footer>
      </section>
    </div>
  ), document.body)
}
