import { useCallback, useEffect, useState } from 'react'
import { api } from '../api.js'
import { formatPrice } from '../format.js'
import ConfirmationCard from '../components/ConfirmationCard.jsx'
import ItemThumb from '../components/ItemThumb.jsx'
import ProductCustomizer from '../components/ProductCustomizer.jsx'

export default function AdminMenu() {
  const [menu, setMenu] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [query, setQuery] = useState('')
  const [editor, setEditor] = useState(null) // { item } to edit, { categoryId } to add
  const [busyId, setBusyId] = useState(null)
  const [actionError, setActionError] = useState('')
  const [confirmation, setConfirmation] = useState(null)

  const load = useCallback(async () => {
    setLoadError('')
    try {
      setMenu(await api('/admin/menu'))
    } catch (e) {
      setLoadError(e.message)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const runAction = async (id, fn) => {
    setActionError('')
    setBusyId(id)
    try {
      await fn()
      await load()
    } catch (e) {
      setActionError(e.message)
    } finally {
      setBusyId(null)
    }
  }

  const toggleAvailable = (item) => runAction(item.id, () =>
    api(`/admin/menu/items/${item.id}/availability`, { method: 'PATCH', body: { available: !item.available } }))

  const remove = (item) => {
    setConfirmation({
      title: 'Delete this menu item?',
      message: `“${item.name}” will be removed from the menu. Past orders will keep their saved copy.`,
      confirmLabel: 'Delete item',
      onConfirm: () => runAction(item.id, () => api(`/admin/menu/items/${item.id}`, { method: 'DELETE' })),
    })
  }

  const categories = menu ?? []
  const allItems = categories.flatMap((c) => c.items)
  const q = query.trim().toLowerCase()
  const visible = categories
    .map((c) => ({ ...c, items: q ? c.items.filter((i) => i.name.toLowerCase().includes(q)) : c.items }))
    .filter((c) => !q || c.items.length > 0)

  return (
    <main className="container">
      <div className="page-intro">
        <span className="eyebrow">Workspace · Catalog</span>
        <h1>Menu management</h1>
        <p className="muted">Keep your dishes, prices, and availability up to date.</p>
      </div>
      <div className="stats">
        <div className="stat"><span>{categories.length}</span>Categories</div>
        <div className="stat"><span>{allItems.length}</span>Menu items</div>
        <div className="stat"><span>{allItems.filter((i) => !i.available).length}</span>Sold out</div>
      </div>

      <div className="grid">
        <CategoryPanel categories={categories} onChanged={load} requestConfirmation={setConfirmation} />

        <section className="card">
          <div className="section-head">
            <h2>Menu items</h2>
            <div className="head-actions">
              <input className="search" type="search" placeholder="Search…" aria-label="Search menu items"
                value={query} onChange={(e) => setQuery(e.target.value)} />
              <button type="button" className="btn btn-small btn-primary" disabled={categories.length === 0}
                onClick={() => setEditor({})}>Add item</button>
            </div>
          </div>

          {actionError && <div className="alert alert-error">{actionError}</div>}
          {loadError && <div className="alert alert-error">{loadError} <button className="link" onClick={load}>Retry</button></div>}

          {menu === null ? (
            !loadError && <div className="spinner" />
          ) : categories.length === 0 ? (
            <p className="empty muted">Create a category first, then add items to it.</p>
          ) : visible.length === 0 ? (
            <p className="empty muted">No items match your search.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Price</th>
                    <th>Status</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                {visible.map((c) => (
                  <tbody key={c.id}>
                    <tr className="group-row">
                      <td colSpan={4}>
                        {c.name} <span className="muted small">· {c.items.length} {c.items.length === 1 ? 'item' : 'items'}</span>
                        <button type="button" className="link small add-link" onClick={() => setEditor({ categoryId: c.id })}>+ Add item</button>
                      </td>
                    </tr>
                    {c.items.length === 0 ? (
                      <tr><td colSpan={4} className="muted small">No items in this category yet.</td></tr>
                    ) : c.items.map((item) => (
                      <tr key={item.id} className={item.available ? '' : 'sold-out-row'}>
                        <td>
                          <div className="item-cell">
                            <ItemThumb item={item} small />
                            <div className="user-cell">
                              <strong>{item.name}</strong>
                              {item.description && <span className="muted small clamp">{item.description}</span>}
                            </div>
                          </div>
                        </td>
                        <td className="nowrap">
                          {item.discountPercent > 0 ? (
                            <span className="price-stack">
                              {item.discountActive && <del className="muted small">{formatPrice(item.price)}</del>}
                              <strong>{formatPrice(item.finalPrice)}</strong>
                              <span className={`badge ${item.discountActive ? 'badge-discount' : 'badge-gray'}`}>
                                {item.discountPercent}% {item.discountActive ? 'off' : 'scheduled'}
                              </span>
                              <span className="muted tiny">
                                {formatDiscountTime(item.discountStartsAt)} – {formatDiscountTime(item.discountEndsAt)} Yangon
                              </span>
                            </span>
                          ) : formatPrice(item.price)}
                        </td>
                        <td>
                          <span className={`badge ${item.available ? 'badge-green' : 'badge-gray'}`}>
                            {item.available ? 'Available' : 'Sold out'}
                          </span>
                        </td>
                        <td>
                          <div className="row-actions">
                            <button type="button" className="btn btn-small btn-secondary" disabled={busyId === item.id}
                              onClick={() => toggleAvailable(item)}>{item.available ? 'Mark sold out' : 'Mark available'}</button>
                            <button type="button" className="btn btn-small btn-secondary" disabled={busyId === item.id}
                              onClick={() => setEditor({ item })}>Edit</button>
                            <button type="button" className="btn btn-small btn-danger" disabled={busyId === item.id}
                              onClick={() => remove(item)}>Delete</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                ))}
              </table>
            </div>
          )}
        </section>
      </div>

      {editor && (
        <ItemEditor item={editor.item} categoryId={editor.categoryId} categories={categories}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null)
            load()
          }} />
      )}
      {confirmation && (
          <ConfirmationCard {...confirmation}
            onConfirm={() => {
              const action = confirmation.onConfirm
              setConfirmation(null)
              action()
            }}
            onClose={() => setConfirmation(null)} />
      )}
    </main>
  )
}

const EMPTY_CATEGORY = { name: '', sortOrder: '' }
const categoryBody = (f) => ({ name: f.name, sortOrder: f.sortOrder === '' ? null : Number(f.sortOrder) })
const formatDiscountTime = (value) => value ? value.replace('T', ' ') : '—'

function CategoryPanel({ categories, onChanged, requestConfirmation }) {
  const [form, setForm] = useState(EMPTY_CATEGORY)
  const [editing, setEditing] = useState(null) // { id, name, sortOrder }
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const run = async (fn) => {
    setError('')
    setBusy(true)
    try {
      await fn()
      await onChanged()
      return true
    } catch (e) {
      setError(e.message)
      return false
    } finally {
      setBusy(false)
    }
  }

  const create = async (e) => {
    e.preventDefault()
    if (await run(() => api('/admin/menu/categories', { method: 'POST', body: categoryBody(form) }))) setForm(EMPTY_CATEGORY)
  }

  const save = async (e) => {
    e.preventDefault()
    if (await run(() => api(`/admin/menu/categories/${editing.id}`, { method: 'PUT', body: categoryBody(editing) }))) setEditing(null)
  }

  const remove = (c) => {
    requestConfirmation({
      title: 'Delete this category?',
      message: `The “${c.name}” category will be deleted.`,
      confirmLabel: 'Delete category',
      onConfirm: () => run(() => api(`/admin/menu/categories/${c.id}`, { method: 'DELETE' })),
    })
  }

  return (
    <section className="card">
      <h2>Categories</h2>
      <p className="muted small">Group the menu, e.g. Mains, Drinks, Desserts. Lower positions are shown first.</p>
      <form onSubmit={create} className="form">
        <div className="form-row">
          <label className="grow">
            Name
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
              required maxLength={60} placeholder="Drinks" />
          </label>
          <label className="position-field">
            Position
            <input type="number" min={0} max={9999} value={form.sortOrder} placeholder="Last"
              onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} />
          </label>
        </div>
        <button className="btn btn-primary btn-block" disabled={busy}>Add category</button>
      </form>
      {error && <div className="alert alert-error">{error}</div>}

      {categories.length > 0 && (
        <ul className="category-list">
          {categories.map((c) => (
            <li key={c.id}>
              {editing?.id === c.id ? (
                <form onSubmit={save} className="category-edit">
                  <input value={editing.name} required maxLength={60} aria-label="Category name" autoFocus
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
                  <input type="number" min={0} max={9999} value={editing.sortOrder} aria-label="Position" className="position-input"
                    onChange={(e) => setEditing({ ...editing, sortOrder: e.target.value })} />
                  <button className="btn btn-small btn-primary" disabled={busy}>Save</button>
                  <button type="button" className="btn btn-small btn-ghost" onClick={() => setEditing(null)}>Cancel</button>
                </form>
              ) : (
                <>
                  <div className="user-cell">
                    <strong>{c.name}</strong>
                    <span className="muted small">{c.items.length} {c.items.length === 1 ? 'item' : 'items'} · position {c.sortOrder}</span>
                  </div>
                  <div className="row-actions">
                    <button type="button" className="btn btn-small btn-secondary" disabled={busy}
                      onClick={() => setEditing({ id: c.id, name: c.name, sortOrder: String(c.sortOrder) })}>Edit</button>
                    <button type="button" className="btn btn-small btn-danger" disabled={busy || c.items.length > 0}
                      title={c.items.length > 0 ? 'Move or delete its items first' : undefined}
                      onClick={() => remove(c)}>Delete</button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function ItemEditor({ item, categoryId, categories, onClose, onSaved }) {
  const [preview, setPreview] = useState(false)
  const [optionGroups, setOptionGroups] = useState(() => (item?.optionGroups ?? []).map((group) => ({
    ...group, _key: `group-${group.id}`,
    options: group.options.map((option) => ({ ...option, _key: `option-${option.id}` })),
  })))
  const [form, setForm] = useState(() => ({
    categoryId: String(item?.categoryId ?? categoryId ?? categories[0]?.id ?? ''),
    name: item?.name ?? '',
    description: item?.description ?? '',
    price: item ? String(item.price) : '',
    discountPercent: String(item?.discountPercent ?? 0),
    discountStartsAt: item?.discountStartsAt?.slice(0, 16) ?? '',
    discountEndsAt: item?.discountEndsAt?.slice(0, 16) ?? '',
    imageUrl: item?.imageUrl ?? '',
    available: item?.available ?? true,
  }))
  const [imageFile, setImageFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!imageFile) {
      setPreviewUrl(null)
      return undefined
    }
    const url = URL.createObjectURL(imageFile)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [imageFile])

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  const updateGroup = (key, patch) => setOptionGroups((groups) => groups.map((group) => group._key === key ? { ...group, ...patch } : group))
  const updateOption = (groupKey, optionKey, patch) => setOptionGroups((groups) => groups.map((group) => group._key !== groupKey ? group : {
    ...group, options: group.options.map((option) => option._key === optionKey ? { ...option, ...patch } : option),
  }))
  const addGroup = () => setOptionGroups((groups) => [...groups, {
    _key: `new-group-${Date.now()}`, name: '', selectionType: 'SINGLE', required: true,
    minSelections: 1, maxSelections: 1, displayOrder: groups.length, active: true,
    options: [{ _key: `new-option-${Date.now()}`, name: '', additionalPrice: '0', available: true, defaultSelected: false, displayOrder: 0 }],
  }])

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const request = {
        categoryId: Number(form.categoryId),
        name: form.name,
        description: form.description.trim() || null,
        price: Number(form.price),
        discountPercent: Number(form.discountPercent),
        discountStartsAt: Number(form.discountPercent) > 0 ? form.discountStartsAt || null : null,
        discountEndsAt: Number(form.discountPercent) > 0 ? form.discountEndsAt || null : null,
        imageUrl: form.imageUrl.trim() || null,
        available: form.available,
        optionGroups: optionGroups.map((group, groupIndex) => ({
          id: Number.isInteger(group.id) ? group.id : null,
          name: group.name,
          selectionType: group.selectionType,
          required: group.required,
          minSelections: Number(group.minSelections),
          maxSelections: group.maxSelections === '' || group.maxSelections == null ? null : Number(group.maxSelections),
          displayOrder: group.displayOrder ?? groupIndex,
          active: group.active,
          options: group.options.map((option, optionIndex) => ({
            id: Number.isInteger(option.id) ? option.id : null,
            name: option.name,
            additionalPrice: Number(option.additionalPrice),
            available: option.available,
            defaultSelected: option.defaultSelected,
            displayOrder: option.displayOrder ?? optionIndex,
          })),
        })),
      }
      let body = request
      if (imageFile) {
        body = new FormData()
        body.append('item', new Blob([JSON.stringify(request)], { type: 'application/json' }))
        body.append('image', imageFile)
      }
      await api(item ? `/admin/menu/items/${item.id}` : '/admin/menu/items', {
        method: item ? 'PUT' : 'POST',
        body,
      })
      onSaved()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="modal modal-form" role="dialog" aria-modal="true" aria-labelledby="item-editor-title">
        <h2 id="item-editor-title">{item ? 'Edit menu item' : 'Add menu item'}</h2>
        <form onSubmit={submit} className="form">
          <label>
            Category
            <select value={form.categoryId} onChange={set('categoryId')} required>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label>
            Name
            <input value={form.name} onChange={set('name')} required maxLength={100} placeholder="Chicken fried rice" autoFocus />
          </label>
          <label>
            Description <span className="muted">(optional)</span>
            <textarea rows={3} value={form.description} onChange={set('description')} maxLength={500}
              placeholder="What's in it, portion size, allergens…" />
          </label>
          <label>
            Price
            <input type="number" inputMode="decimal" min="0" max="999999.99" step="0.01" required
              value={form.price} onChange={set('price')} placeholder="0.00" />
          </label>
          <label>
            Discount <span className="muted">(percent; time zone: Asia/Yangon)</span>
            <div className="percent-field">
              <input type="number" inputMode="numeric" min="0" max="100" step="1" required
                value={form.discountPercent} onChange={set('discountPercent')} placeholder="0" />
              <span>%</span>
            </div>
          </label>
          {Number(form.discountPercent) > 0 && (
            <div className="form-row">
              <label className="grow">
                From
                <input type="datetime-local" required value={form.discountStartsAt}
                  onChange={set('discountStartsAt')} />
              </label>
              <label className="grow">
                To
                <input type="datetime-local" required value={form.discountEndsAt}
                  onChange={set('discountEndsAt')} />
              </label>
            </div>
          )}
          <label>
            Food image <span className="muted">(optional, PNG or JPEG up to 5 MB)</span>
            <input type="file" accept="image/png,image/jpeg"
              onChange={(e) => setImageFile(e.target.files?.[0] ?? null)} />
          </label>
          {(previewUrl || form.imageUrl) && (
            <div className="image-preview-field">
              <ItemThumb item={{ name: form.name || 'Food', imageUrl: previewUrl || form.imageUrl }} />
              <button type="button" className="btn btn-small btn-ghost"
                onClick={() => {
                  setImageFile(null)
                  setForm({ ...form, imageUrl: '' })
                }}>Remove image</button>
            </div>
          )}
          <label className="checkbox">
            <input type="checkbox" checked={form.available} onChange={set('available')} />
            Available to order
          </label>
          <section className="modifier-admin-section" aria-labelledby="modifier-admin-title">
            <div className="section-head modifier-admin-heading">
              <div><h3 id="modifier-admin-title">Customization options</h3><p className="muted small">Let customers build this item their way.</p></div>
              <button type="button" className="btn btn-small btn-secondary" onClick={addGroup}>Add group</button>
            </div>
            {optionGroups.length === 0 && <p className="empty muted">No customization groups yet. Add a group for sizes, flavors, or toppings.</p>}
            <div className="modifier-admin-groups">
              {optionGroups.map((group, groupIndex) => (
                <fieldset className="modifier-admin-group" key={group._key}>
                  <div className="modifier-admin-group-head">
                    <label className="grow">Group name
                      <input value={group.name} required maxLength={100} placeholder="Choose a size"
                        onChange={(event) => updateGroup(group._key, { name: event.target.value })} />
                    </label>
                    <button type="button" className="btn btn-small btn-danger" aria-label={`Delete ${group.name || 'option group'}`}
                      onClick={() => setOptionGroups((groups) => groups.filter((entry) => entry._key !== group._key))}>Remove</button>
                  </div>
                  <div className="modifier-admin-settings">
                    <label>Selection type
                      <select value={group.selectionType} onChange={(event) => updateGroup(group._key, {
                        selectionType: event.target.value, maxSelections: event.target.value === 'SINGLE' ? 1 : '',
                        minSelections: event.target.value === 'SINGLE' ? (group.required ? 1 : 0) : group.minSelections,
                      })}>
                        <option value="SINGLE">Single choice · radio</option><option value="MULTIPLE">Multiple choice · checkboxes</option>
                      </select>
                    </label>
                    <label>Minimum
                      <input type="number" min="0" max="50" value={group.minSelections}
                        onChange={(event) => updateGroup(group._key, { minSelections: Number(event.target.value), required: Number(event.target.value) > 0 })} />
                    </label>
                    <label>Maximum
                      <input type="number" min="1" max="50" value={group.maxSelections ?? ''} placeholder="No limit"
                        disabled={group.selectionType === 'SINGLE'} onChange={(event) => updateGroup(group._key, { maxSelections: event.target.value })} />
                    </label>
                    <label>Display order
                      <input type="number" min="0" value={group.displayOrder ?? groupIndex}
                        onChange={(event) => updateGroup(group._key, { displayOrder: Number(event.target.value) })} />
                    </label>
                  </div>
                  <div className="modifier-admin-flags">
                    <label className="checkbox"><input type="checkbox" checked={group.required}
                      onChange={(event) => updateGroup(group._key, { required: event.target.checked,
                        minSelections: event.target.checked ? Math.max(1, group.minSelections) : 0 })} /> Required</label>
                    <label className="checkbox"><input type="checkbox" checked={group.active}
                      onChange={(event) => updateGroup(group._key, { active: event.target.checked })} /> Active</label>
                  </div>
                  <div className="modifier-admin-options">
                    {group.options.map((option, optionIndex) => (
                      <div className="modifier-admin-option" key={option._key}>
                        <label className="grow">Option name
                          <input value={option.name} required maxLength={100} placeholder="Medium"
                            onChange={(event) => updateOption(group._key, option._key, { name: event.target.value })} />
                        </label>
                        <label className="modifier-price-field">Extra price
                          <input type="number" min="0" max="999999.99" step="0.01" value={option.additionalPrice} required
                            onChange={(event) => updateOption(group._key, option._key, { additionalPrice: event.target.value })} />
                        </label>
                        <label className="modifier-order-field">Order
                          <input type="number" min="0" value={option.displayOrder ?? optionIndex}
                            onChange={(event) => updateOption(group._key, option._key, { displayOrder: Number(event.target.value) })} />
                        </label>
                        <label className="checkbox"><input type="checkbox" checked={option.available}
                          onChange={(event) => updateOption(group._key, option._key, { available: event.target.checked })} /> Available</label>
                        <label className="checkbox"><input type="checkbox" checked={option.defaultSelected}
                          onChange={(event) => updateOption(group._key, option._key, { defaultSelected: event.target.checked })} /> Default</label>
                        <button type="button" className="btn btn-small btn-ghost" aria-label={`Remove ${option.name || 'option'}`}
                          onClick={() => updateGroup(group._key, { options: group.options.filter((entry) => entry._key !== option._key) })}>×</button>
                      </div>
                    ))}
                    <button type="button" className="link small" onClick={() => updateGroup(group._key, { options: [...group.options, {
                      _key: `new-option-${Date.now()}`, name: '', additionalPrice: '0', available: true,
                      defaultSelected: false, displayOrder: group.options.length,
                    }] })}>+ Add option</button>
                  </div>
                </fieldset>
              ))}
            </div>
          </section>
          {error && <div className="alert alert-error">{error}</div>}
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <button type="button" className="btn btn-secondary" onClick={() => setPreview(true)}>Preview</button>
            <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : item ? 'Save changes' : 'Add item'}</button>
          </div>
        </form>
      </div>
      {preview && <ProductCustomizer preview item={{ ...form, id: item?.id ?? 'preview', name: form.name || 'Product preview',
        imageUrl: previewUrl || form.imageUrl, price: Number(form.price) || 0, finalPrice: Number(form.price) || 0,
        available: form.available, optionGroups: optionGroups.map((group, index) => ({
          ...group, id: group.id ?? group._key ?? index,
          options: group.options.map((option, optionIndex) => ({
            ...option, id: option.id ?? option._key ?? optionIndex, additionalPrice: Number(option.additionalPrice) || 0,
          })),
        })) }} onClose={() => setPreview(false)} />}
    </div>
  )
}
