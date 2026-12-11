import { useCallback, useEffect, useState } from 'react'
import { api, assetUrl } from '../api.js'
import ConfirmationCard from '../components/ConfirmationCard.jsx'

export default function AdminAds() {
  const [advertisements, setAdvertisements] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [editor, setEditor] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [confirmation, setConfirmation] = useState(null)

  const load = useCallback(async () => {
    try {
      setAdvertisements(await api('/admin/advertisements'))
      setLoadError('')
    } catch (error) {
      setLoadError(error.message)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const toggleActive = async (advertisement) => {
    setBusyId(advertisement.id)
    setLoadError('')
    try {
      const updated = await api(`/admin/advertisements/${advertisement.id}/active`, {
        method: 'PATCH',
        body: { active: !advertisement.active },
      })
      setAdvertisements((current) => current.map((item) => item.id === updated.id ? updated : item))
    } catch (error) {
      setLoadError(error.message)
    } finally {
      setBusyId(null)
    }
  }

  const remove = (advertisement) => setConfirmation({
    title: 'Delete this advertisement?',
    message: `“${advertisement.title}” will be removed from the customer slider.`,
    confirmLabel: 'Delete advertisement',
    onConfirm: async () => {
      setConfirmation(null)
      setBusyId(advertisement.id)
      try {
        await api(`/admin/advertisements/${advertisement.id}`, { method: 'DELETE' })
        setAdvertisements((current) => current.filter((item) => item.id !== advertisement.id))
        setLoadError('')
      } catch (error) {
        setLoadError(error.message)
      } finally {
        setBusyId(null)
      }
    },
  })

  return (
    <main className="container">
      <div className="page-intro ads-intro">
        <div>
          <span className="eyebrow">Workspace · Promotions</span>
          <h1>Advertisements</h1>
          <p className="muted">Create the moments customers see while they browse the menu.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setEditor({})}>＋ Add slide</button>
      </div>

      <div className="ads-summary">
        <span className="ads-summary-icon" aria-hidden="true">✳</span>
        <span><strong>{advertisements?.filter((item) => item.active).length ?? 0} live slides</strong>
          <small>Active slides rotate on the customer menu.</small></span>
      </div>

      {loadError && <div className="alert alert-error">{loadError} <button type="button" className="link" onClick={load}>Retry</button></div>}

      {advertisements === null ? (
        !loadError && <div className="spinner" />
      ) : advertisements.length === 0 ? (
        <section className="ads-empty card">
          <span className="ads-empty-icon" aria-hidden="true">✦</span>
          <h2>Your first story starts here</h2>
          <p className="muted">Add an image, a short message, and an optional link to create your first slide.</p>
          <button type="button" className="btn btn-primary" onClick={() => setEditor({})}>Create an advertisement</button>
        </section>
      ) : (
        <section className="ads-grid" aria-label="Advertisement slides">
          {advertisements.map((advertisement) => (
            <article key={advertisement.id} className={`ad-admin-card ${advertisement.active ? '' : 'is-inactive'}`}>
              <div className="ad-admin-image-wrap">
                <img src={assetUrl(advertisement.imageUrl)} alt="" className="ad-admin-image" />
                <span className={`badge ${advertisement.active ? 'badge-green' : 'badge-gray'}`}>
                  {advertisement.active ? 'Live' : 'Hidden'}
                </span>
              </div>
              <div className="ad-admin-copy">
                <span className="eyebrow">Slide #{advertisement.id}</span>
                <h2>{advertisement.title}</h2>
                {advertisement.caption && <p className="muted small">{advertisement.caption}</p>}
                {advertisement.linkUrl && <span className="ad-admin-link">{advertisement.linkUrl}</span>}
                <div className="ad-admin-actions">
                  <button type="button" className="btn btn-small btn-secondary" disabled={busyId === advertisement.id}
                    onClick={() => setEditor(advertisement)}>Edit</button>
                  <button type="button" className="btn btn-small btn-ghost" disabled={busyId === advertisement.id}
                    onClick={() => toggleActive(advertisement)}>{advertisement.active ? 'Hide' : 'Publish'}</button>
                  <button type="button" className="btn btn-small btn-danger" disabled={busyId === advertisement.id}
                    onClick={() => remove(advertisement)}>Delete</button>
                </div>
              </div>
            </article>
          ))}
        </section>
      )}

      {editor !== null && <AdvertisementEditor advertisement={editor.id ? editor : null}
        onClose={() => setEditor(null)} onSaved={() => { setEditor(null); load() }} />}
      {confirmation && (
        <ConfirmationCard {...confirmation} onConfirm={confirmation.onConfirm}
          onClose={() => setConfirmation(null)} />
      )}
    </main>
  )
}

function AdvertisementEditor({ advertisement, onClose, onSaved }) {
  const [menu, setMenu] = useState(null)
  const [menuError, setMenuError] = useState('')
  const [form, setForm] = useState(() => ({
    title: advertisement?.title ?? '',
    caption: advertisement?.caption ?? '',
    linkUrl: advertisement?.linkUrl ?? '',
    menuItemId: advertisement?.menuItemId ? String(advertisement.menuItemId) : '',
    categoryId: '',
    price: '',
  }))
  const [imageFile, setImageFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api('/menu').then(setMenu).catch((error) => setMenuError(error.message))
  }, [])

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
    const onKey = (event) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }))
  const menuItems = (menu ?? []).flatMap((category) => category.items.map((item) => ({ ...item, categoryName: category.name })))
  const exactMatch = menuItems.find((item) => item.name.trim().toLocaleLowerCase() === form.title.trim().toLocaleLowerCase())
  const createMenuItem = !form.menuItemId && !advertisement

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setBusy(true)
    let createdMenuItemId = null
    try {
      let menuItemId = form.menuItemId ? Number(form.menuItemId) : null
      if (createMenuItem) {
        const itemRequest = {
          categoryId: Number(form.categoryId || menu?.[0]?.id), name: form.title.trim(),
          description: form.caption.trim() || null, price: Number(form.price),
          discountPercent: 0, available: true, optionGroups: [],
        }
        let itemBody = itemRequest
        if (imageFile) {
          itemBody = new FormData()
          itemBody.append('item', new Blob([JSON.stringify(itemRequest)], { type: 'application/json' }))
          itemBody.append('image', imageFile)
        }
        const item = await api('/admin/menu/items', { method: 'POST', body: itemBody })
        menuItemId = item.id
        createdMenuItemId = item.id
      }
      const body = new FormData()
      body.append('advertisement', new Blob([JSON.stringify({
        title: form.title,
        caption: form.caption.trim() || null,
        linkUrl: form.linkUrl.trim() || null,
        menuItemId,
      })], { type: 'application/json' }))
      if (imageFile) body.append('image', imageFile)
      await api(advertisement ? `/admin/advertisements/${advertisement.id}` : '/admin/advertisements', {
        method: advertisement ? 'PUT' : 'POST',
        body,
      })
      onSaved()
    } catch (submitError) {
      if (createdMenuItemId) {
        try { await api(`/admin/menu/items/${createdMenuItemId}`, { method: 'DELETE' }) } catch { /* Keep the original save error visible. */ }
      }
      setError(submitError.message)
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="modal modal-form ad-editor" role="dialog" aria-modal="true" aria-labelledby="ad-editor-title">
        <span className="eyebrow">Customer menu · Slide</span>
        <h2 id="ad-editor-title">{advertisement ? 'Edit advertisement' : 'Create a slide'}</h2>
        <form onSubmit={submit} className="form">
          <label>
            Title
            <input value={form.title} onChange={set('title')} required maxLength={100}
              placeholder="A fresh taste of something special" autoFocus />
          </label>
          <fieldset className="ad-menu-link">
            <legend>Where should this ad take customers?</legend>
            {menuError && <div className="alert alert-error">Menu could not be loaded: {menuError}</div>}
            {menu === null ? <span className="muted small">Loading menu and categories…</span> : (
              <>
                {exactMatch && !form.menuItemId && <p className="ad-match-note">“{exactMatch.name}” already exists in {exactMatch.categoryName}. Choose it below to connect the ad to that item.</p>}
                <label>Does this already exist on the menu?
                  <select value={form.menuItemId || (advertisement ? 'none' : 'new')} onChange={(event) => setForm((current) => ({ ...current, menuItemId: ['new', 'none'].includes(event.target.value) ? '' : event.target.value }))}>
                    {advertisement && <option value="none">No menu destination</option>}
                    {!advertisement && <option value="new">No — add “{form.title || 'this item'}” to a category</option>}
                    {menuItems.map((item) => <option key={item.id} value={item.id}>Yes — {item.name} · {item.categoryName}</option>)}
                  </select>
                </label>
                {createMenuItem && (
                  <div className="form-row ad-menu-create-fields">
                    <label className="grow">Category
                      <select value={form.categoryId || menu?.[0]?.id || ''} onChange={set('categoryId')} required>
                        {(menu ?? []).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                      </select>
                    </label>
                    <label className="grow">Price
                      <input type="number" min="0" max="999999.99" step="0.01" required value={form.price} onChange={set('price')} placeholder="0.00" />
                    </label>
                  </div>
                )}
                {menu?.length === 0 && <p className="muted small">Create a category in Menu management first.</p>}
              </>
            )}
          </fieldset>
          <label>
            Caption <span className="muted">(optional)</span>
            <textarea rows={3} value={form.caption} onChange={set('caption')} maxLength={300}
              placeholder="A short message customers will remember…" />
          </label>
          <label>
            Link <span className="muted">(optional · http or https)</span>
            <input type="url" value={form.linkUrl} onChange={set('linkUrl')} maxLength={500}
              placeholder="https://example.com/offer" />
          </label>
          <label>
            Image <span className="muted">(PNG or JPEG, up to 5 MB){advertisement ? ' · leave empty to keep current' : ''}</span>
            <input type="file" accept="image/png,image/jpeg" required={!advertisement}
              onChange={(event) => setImageFile(event.target.files?.[0] ?? null)} />
            {createMenuItem && <small className="muted">This image will also be used for the new menu item.</small>}
          </label>
          {(previewUrl || advertisement?.imageUrl) && (
            <img className="ad-editor-preview" src={previewUrl || assetUrl(advertisement.imageUrl)} alt="Advertisement preview" />
          )}
          {error && <div className="alert alert-error">{error}</div>}
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <button className="btn btn-primary" disabled={busy || (!advertisement && !imageFile) || menu === null || (createMenuItem && (!menu?.length || !form.price))}>
              {busy ? 'Saving…' : advertisement ? 'Save changes' : 'Create slide'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
