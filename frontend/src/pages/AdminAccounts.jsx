import { useCallback, useEffect, useState } from 'react'
import { api } from '../api.js'
import ConfirmationCard from '../components/ConfirmationCard.jsx'
import { formatDate } from '../format.js'

const PERMISSIONS = [
  { key: 'ORDERS', label: 'Order service', description: 'View active orders and change their status.' },
  { key: 'PAYMENTS', label: 'Payments', description: 'Verify payments and manage the payment QR.' },
  { key: 'MENU', label: 'Menu management', description: 'Manage menu items, categories, and pricing.' },
  { key: 'CUSTOMER_ACCOUNTS', label: 'Customer accounts', description: 'Create and manage QR login accounts.' },
  { key: 'ORDER_HISTORY', label: 'Order history', description: 'View completed and cancelled orders.' },
  { key: 'DELETE_HISTORY', label: 'Delete history', description: 'Permanently delete final orders.' },
  { key: 'ORDER_VISIBILITY', label: 'Customer visibility', description: 'Show or hide completed orders from customers.' },
]

const EMPTY_FORM = {
  fullName: '',
  username: '',
  email: '',
  password: '',
  permissions: ['ORDERS'],
}

export default function AdminAccounts() {
  const [admins, setAdmins] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [form, setForm] = useState(EMPTY_FORM)
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmation, setConfirmation] = useState(null)

  const load = useCallback(async () => {
    try {
      setAdmins(await api('/admin/admins'))
      setLoadError('')
    } catch (error) {
      setLoadError(error.message)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const createAdmin = async (event) => {
    event.preventDefault()
    setFormError('')
    setBusy(true)
    try {
      await api('/admin/admins', {
        method: 'POST',
        body: { ...form, email: form.email.trim() || null },
      })
      setForm(EMPTY_FORM)
      await load()
    } catch (error) {
      setFormError(error.message)
    } finally {
      setBusy(false)
    }
  }

  const updateAdmin = async (id, changes) => {
    try {
      const updated = await api(`/admin/admins/${id}${changes.permissions ? '/permissions' : '/status'}`, {
        method: 'PATCH',
        body: changes,
      })
      setAdmins((current) => current.map((admin) => admin.id === updated.id ? updated : admin))
    } catch (error) {
      setLoadError(error.message)
    }
  }

  const removeAdmin = async (id) => {
    try {
      await api(`/admin/admins/${id}`, { method: 'DELETE' })
      setAdmins((current) => current.filter((admin) => admin.id !== id))
    } catch (error) {
      setLoadError(error.message)
    }
  }

  const toggleFormPermission = (key) => setForm((current) => ({
    ...current,
    permissions: togglePermission(current.permissions, key),
  }))

  return (
    <main className="container">
      <div className="page-intro">
        <span className="eyebrow">Super admin · Team access</span>
        <h1>Admin accounts</h1>
        <p className="muted">Create staff logins and grant only the access each person needs.</p>
      </div>

      {loadError && <div className="alert alert-error">{loadError} <button type="button" className="link" onClick={load}>Retry</button></div>}

      <div className="staff-layout">
        <section className="card">
          <div className="section-head">
            <div>
              <span className="eyebrow">New team member</span>
              <h2>Create an admin</h2>
            </div>
          </div>
          <form className="form" onSubmit={createAdmin}>
            <label>
              Full name
              <input value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })}
                required maxLength={100} placeholder="Alex Morgan" />
            </label>
            <label>
              Username
              <input value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })}
                required minLength={3} maxLength={50} pattern="[A-Za-z0-9._\-]+"
                title="Letters, digits, '.', '_' or '-'" placeholder="alex.morgan" />
            </label>
            <label>
              Email <span className="muted">(optional)</span>
              <input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })}
                maxLength={150} placeholder="alex@example.com" />
            </label>
            <label>
              Temporary password
              <input type="password" autoComplete="new-password" value={form.password}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
                required minLength={8} maxLength={100} />
            </label>
            <PermissionChoices permissions={form.permissions} onToggle={toggleFormPermission} />
            {formError && <div className="alert alert-error">{formError}</div>}
            <button type="submit" className="btn btn-primary btn-block" disabled={busy || form.permissions.length === 0}>
              {busy ? 'Creating…' : 'Create admin account'}
            </button>
          </form>
        </section>

        <section>
          <div className="staff-section-head">
            <div>
              <span className="eyebrow">Team access</span>
              <h2>Admin team</h2>
            </div>
            <span className="badge badge-primary">{admins?.length ?? 0} accounts</span>
          </div>
          {admins === null ? (
            !loadError && <div className="spinner" />
          ) : admins.length === 0 ? (
            <div className="card empty"><p className="muted">No admin accounts yet. Create your first team login.</p></div>
          ) : (
            <div className="staff-list">
              {admins.map((admin) => (
                <AdminCard key={admin.id} admin={admin} onUpdate={updateAdmin}
                  onDelete={removeAdmin} requestConfirmation={setConfirmation} />
              ))}
            </div>
          )}
        </section>
      </div>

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

function AdminCard({ admin, onUpdate, onDelete, requestConfirmation }) {
  const [permissions, setPermissions] = useState(admin.permissions ?? [])
  const [busy, setBusy] = useState(false)
  const samePermissions = sameSet(permissions, admin.permissions ?? [])

  useEffect(() => {
    setPermissions(admin.permissions ?? [])
  }, [admin.permissions])

  const savePermissions = async () => {
    setBusy(true)
    await onUpdate(admin.id, { permissions })
    setBusy(false)
  }

  const updateStatus = () => requestConfirmation({
    title: admin.enabled ? 'Disable this admin?' : 'Enable this admin?',
    message: admin.enabled
      ? `${admin.fullName} will be signed out and will no longer be able to access the admin workspace.`
      : `${admin.fullName} will be able to sign in again with their existing permissions.`,
    confirmLabel: admin.enabled ? 'Disable admin' : 'Enable admin',
    onConfirm: () => onUpdate(admin.id, { enabled: !admin.enabled }),
  })

  const deleteAccount = () => requestConfirmation({
    title: 'Delete this admin account?',
    message: `${admin.fullName} will lose access. This cannot be undone.`,
    confirmLabel: 'Delete admin',
    onConfirm: async () => {
      setBusy(true)
      await onDelete(admin.id)
      setBusy(false)
    },
  })

  return (
    <article className={`card staff-card ${admin.enabled ? '' : 'staff-disabled'}`}>
      <header className="staff-card-head">
        <div className="staff-avatar">{admin.fullName.trim().charAt(0).toUpperCase()}</div>
        <div className="staff-identity">
          <strong>{admin.fullName}</strong>
          <span className="muted small">@{admin.username}{admin.email ? ` · ${admin.email}` : ''}</span>
        </div>
        <span className={`badge ${admin.enabled ? 'badge-green' : 'badge-gray'}`}>
          {admin.enabled ? 'Active' : 'Disabled'}
        </span>
      </header>
      <p className="muted tiny staff-created">Created {formatDate(admin.createdAt)} · Changes sign out existing sessions.</p>
      <PermissionChoices permissions={permissions} onToggle={(key) => setPermissions((current) => togglePermission(current, key))} />
      <div className="staff-actions">
        <button type="button" className="btn btn-small btn-primary" disabled={busy || samePermissions || permissions.length === 0}
          onClick={savePermissions}>{busy ? 'Saving…' : 'Save permissions'}</button>
        <button type="button" className="btn btn-small btn-secondary" disabled={busy} onClick={updateStatus}>
          {admin.enabled ? 'Disable' : 'Enable'}
        </button>
        <button type="button" className="btn btn-small btn-danger" disabled={busy} onClick={deleteAccount}>Delete</button>
      </div>
    </article>
  )
}

function PermissionChoices({ permissions, onToggle }) {
  return (
    <fieldset className="permission-choices">
      <legend>Permissions</legend>
      {PERMISSIONS.map((permission) => (
        <label key={permission.key} className="permission-choice">
          <input type="checkbox" checked={permissions.includes(permission.key)}
            onChange={() => onToggle(permission.key)} />
          <span>
            <strong>{permission.label}</strong>
            <small>{permission.description}</small>
          </span>
        </label>
      ))}
    </fieldset>
  )
}

function togglePermission(permissions, key) {
  const selected = new Set(permissions)
  if (selected.has(key)) {
    selected.delete(key)
    if (key === 'ORDER_HISTORY') {
      selected.delete('DELETE_HISTORY')
      selected.delete('ORDER_VISIBILITY')
    }
  } else {
    selected.add(key)
    if (key === 'DELETE_HISTORY' || key === 'ORDER_VISIBILITY') selected.add('ORDER_HISTORY')
  }
  return [...selected]
}

function sameSet(left, right) {
  return left.length === right.length && left.every((value) => right.includes(value))
}
