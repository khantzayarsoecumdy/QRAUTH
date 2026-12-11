import { useEffect } from 'react'

/** Shows a freshly issued QR code with download / print options. */
export default function QrModal({ data, title, onClose }) {
  const { user, qrImage } = data

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const print = () => {
    const w = window.open('', '_blank', 'width=520,height=680')
    if (!w) return
    w.document.write(`<!doctype html><html><head><title>QR login - ${escapeHtml(user.fullName)}</title>
      <style>
        body{font-family:system-ui,sans-serif;display:flex;justify-content:center;padding:32px;margin:0}
        .card{border:2px dashed #999;border-radius:16px;padding:28px 32px;text-align:center;width:340px}
        h2{margin:0 0 4px} p{margin:4px 0;color:#444} img{width:280px;height:280px;margin:16px 0}
        small{color:#777}
      </style></head><body>
      <div class="card">
        <h2>${escapeHtml(user.fullName)}</h2>
        <p>@${escapeHtml(user.username)}</p>
        <img src="${qrImage}" alt="Login QR code" />
        <p><strong>Scan this code on the login page to sign in.</strong></p>
        <small>Keep it private - anyone with this code can sign in as you.</small>
      </div>
      <script>window.addEventListener('load', function () { window.print() })</script>
      </body></html>`)
    w.document.close()
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="qr-modal-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="qr-modal-title">{title}</h2>
        <p className="muted">
          {user.fullName} <span className="mono">@{user.username}</span>
        </p>
        <img className="qr-image" src={qrImage} alt={`Login QR code for ${user.username}`} />
        <div className="alert alert-warning">
          Save or print this QR code now. For security it is stored only as a hash and
          <strong> cannot be shown again</strong>. If it is lost, generate a new one.
        </div>
        <div className="modal-actions">
          <a className="btn btn-primary" href={qrImage} download={`qr-login-${user.username}.png`}>Download PNG</a>
          <button type="button" className="btn btn-secondary" onClick={print}>Print</button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  )
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
}
