import { useCallback, useEffect, useRef, useState } from 'react'
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode'

const REGION_ID = 'qr-reader-region'
const SAME_CODE_COOLDOWN_MS = 3000

/**
 * Scans a QR code with the device camera, or from an uploaded image.
 * `onScan(text)` is awaited; while it runs, further detections are ignored, and the same
 * code is not re-submitted for a few seconds (the camera reports it on every frame).
 */
export default function QrScanner({ onScan }) {
  const scannerRef = useRef(null)
  const busyRef = useRef(false)
  const lastRef = useRef({ text: '', at: 0 })
  const onScanRef = useRef(onScan)
  const mountedRef = useRef(false)
  const [cameraState, setCameraState] = useState('idle') // idle | starting | scanning
  const [error, setError] = useState('')

  useEffect(() => {
    onScanRef.current = onScan
  }, [onScan])

  const getScanner = () => {
    if (!scannerRef.current) {
      scannerRef.current = new Html5Qrcode(REGION_ID, {
        verbose: false,
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
      })
    }
    return scannerRef.current
  }

  const handleDecoded = useCallback(async (text, force = false) => {
    const last = lastRef.current
    if (busyRef.current) return
    if (!force && last.text === text && Date.now() - last.at < SAME_CODE_COOLDOWN_MS) return
    busyRef.current = true
    try {
      await onScanRef.current(text)
    } finally {
      busyRef.current = false
      lastRef.current = { text, at: Date.now() }
    }
  }, [])

  const startCamera = async () => {
    setError('')
    setCameraState('starting')
    const scanner = getScanner()
    try {
      await scanner.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: (w, h) => {
            const size = Math.max(150, Math.floor(Math.min(w, h) * 0.7))
            return { width: size, height: size }
          },
        },
        (text) => handleDecoded(text),
        () => {}, // "no QR in this frame" - ignore
      )
      if (!mountedRef.current) {
        // Unmounted while the camera was starting: release it right away.
        scanner.stop().then(() => scanner.clear()).catch(() => {})
        return
      }
      setCameraState('scanning')
    } catch (e) {
      if (!mountedRef.current) return
      setCameraState('idle')
      setError(cameraErrorMessage(e))
    }
  }

  const stopCamera = async () => {
    const scanner = scannerRef.current
    if (scanner?.isScanning) {
      await scanner.stop()
      scanner.clear()
    }
    setCameraState('idle')
  }

  // Release the camera when the component unmounts (e.g. after a successful login).
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      const scanner = scannerRef.current
      if (scanner?.isScanning) {
        scanner.stop().then(() => scanner.clear()).catch(() => {})
      }
    }
  }, [])

  const onFileChosen = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = '' // allow choosing the same file again
    if (!file) return
    setError('')
    if (scannerRef.current?.isScanning) await stopCamera()

    let text
    try {
      text = await getScanner().scanFile(file, false)
    } catch {
      setError('No QR code found in that image. Try a sharper, well-lit photo.')
      return
    }
    await handleDecoded(text, true)
  }

  return (
    <div className="scanner">
      <div className={`scanner-view ${cameraState === 'scanning' ? 'active' : ''}`}>
        <div id={REGION_ID} />
        {cameraState !== 'scanning' && (
          <div className="scanner-placeholder">
            <QrIcon />
            <p>{cameraState === 'starting' ? 'Starting camera…' : 'Point your camera at your login QR code'}</p>
          </div>
        )}
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="scanner-actions">
        {cameraState === 'scanning' ? (
          <button type="button" className="btn btn-secondary" onClick={stopCamera}>Stop camera</button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={startCamera} disabled={cameraState === 'starting'}>
            {cameraState === 'starting' ? 'Starting…' : 'Scan with camera'}
          </button>
        )}
        <label className="btn btn-secondary">
          Upload QR image
          <input type="file" accept="image/*" onChange={onFileChosen} hidden />
        </label>
      </div>
    </div>
  )
}

function cameraErrorMessage(e) {
  const msg = String(e?.message ?? e ?? '')
  if (!window.isSecureContext) {
    return 'The camera only works over HTTPS or on localhost. Upload a photo of the QR code instead, or start the frontend with "npm run dev:https".'
  }
  if (/NotAllowed|Permission/i.test(msg)) {
    return 'Camera access was denied. Allow camera access for this site, or upload a photo of the QR code.'
  }
  if (/NotFound|not found|no camera|Overconstrained/i.test(msg)) {
    return 'No camera was found. Upload a photo of the QR code instead.'
  }
  if (/NotReadable|in use|Could not start video/i.test(msg)) {
    return 'The camera is in use by another application.'
  }
  return `Could not start the camera. ${msg}`
}

function QrIcon() {
  return (
    <svg width="56" height="56" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M3 3h8v8H3zm2 2v4h4V5zm8-2h8v8h-8zm2 2v4h4V5zM3 13h8v8H3zm2 2v4h4v-4zm13-2h3v3h-3zm-5 0h3v3h-3zm3 3h3v3h-3zm-3 3h3v2h-3zm5 0h3v2h-3z" />
    </svg>
  )
}
