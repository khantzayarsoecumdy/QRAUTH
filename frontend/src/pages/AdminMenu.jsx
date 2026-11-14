import { useCallback, useEffect, useState } from 'react'
import { api } from '../api.js'
import { formatPrice } from '../format.js'
import ItemThumb from '../components/ItemThumb.jsx'

export default function AdminMenu() {
  const [menu, setMenu] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [query, setQuery] = useState('')
  const [editor, setEditor] = useState(null) // { item } to edit, { categoryId } to add
  const [busyId, setBusyId] = useState(null)
  const [actionError, setActionError] = useState('')

  const load = useCallback(async () => {
    setLoadError('')
    try {
      setMenu(await api('/menu'))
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
    if (!window.confirm(`Delete "${item.name}" from the menu?\n\nPast orders keep their own copy of the item.`)) return
    runAction(item.id, () => api(`/admin/menu/items/${item.id}`, { method: 'DELETE' }))
  }

  const categories = menu ?? []
  const allItems = categories.flatMap((c) => c.items)
  const q = query.trim().toLowerCase()
  const visible = categories
    .map((c) => ({ ...c, items: q ? c.items.filter((i) => i.name.toLowerCase().includes(q)) : c.items }))
    .filter((c) => !q || c.items.length > 0)

  return (
    <main className="container">
      <div className="stats">
        <div className="stat"><span>{categories.length}</span>Categories</div>
        <div className="stat"><span>{allItems.length}</span>Menu items</div>
        <div className="stat"><span>{allItems.filter((i) => !i.available).length}</span>Sold out</div>
      </div>

      <div className="grid">
        <CategoryPanel categories={categories} onChanged={load} />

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
                        <td className="nowrap">{formatPrice(item.price)}</td>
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
    </main>
  )
}

const EMPTY_CATEGORY = { name: '', sortOrder: '' }
const categoryBody = (f) => ({ name: f.name, sortOrder: f.sortOrder === '' ? null : Number(f.sortOrder) })

function CategoryPanel({ categories, onChanged }) {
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
    if (!window.confirm(`Delete the category "${c.name}"?`)) return
    run(() => api(`/admin/menu/categories/${c.id}`, { method: 'DELETE' }))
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
  const [form, setForm] = useState(() => ({
    categoryId: String(item?.categoryId ?? categoryId ?? categories[0]?.id ?? ''),
    name: item?.name ?? '',
    description: item?.description ?? '',
    price: item ? String(item.price) : '',
    imageUrl: item?.imageUrl ?? '',
    available: item?.available ?? true,
  }))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await api(item ? `/admin/menu/items/${item.id}` : '/admin/menu/items', {
        method: item ? 'PUT' : 'POST',
        body: {
          categoryId: Number(form.categoryId),
          name: form.name,
          description: form.description.trim() || null,
          price: Number(form.price),
          imageUrl: form.imageUrl.trim() || null,
          available: form.available,
        },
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
            Image URL <span className="muted">(optional)</span>
            <input type="url" value={form.imageUrl} onChange={set('imageUrl')} maxLength={500} placeholder="https://…" />
          </label>
          <label className="checkbox">
            <input type="checkbox" checked={form.available} onChange={set('available')} />
            Available to order
          </label>
          {error && <div className="alert alert-error">{error}</div>}
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : item ? 'Save changes' : 'Add item'}</button>
          </div>
        </form>
      </div>
    </div>
  )
}
