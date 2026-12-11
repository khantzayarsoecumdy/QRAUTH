// Leave empty in dev (Vite proxies /api to the backend). For a separate deployment set
// VITE_API_BASE_URL, e.g. https://api.example.com
const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')
const TOKEN_KEY = 'qrlogin.token'

export function assetUrl(path) {
  return `${BASE_URL}${path}`
}

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

let unauthorizedHandler = () => {}

/** Called when a request made with a token gets 401 (expired / revoked session). */
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler
}

export async function api(path, { method = 'GET', body } = {}) {
  const token = tokenStore.get()
  const headers = {}
  if (token) headers.Authorization = `Bearer ${token}`
  const isFormData = body instanceof FormData
  if (body !== undefined && !isFormData) headers['Content-Type'] = 'application/json'

  let res
  try {
    res = await fetch(`${BASE_URL}/api${path}`, {
      method,
      headers,
      body: body !== undefined ? (isFormData ? body : JSON.stringify(body)) : undefined,
    })
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Is the backend running?')
  }

  if (res.status === 204) return null
  const data = await res.json().catch(() => null)

  if (!res.ok) {
    if (res.status === 401 && token) unauthorizedHandler()
    throw new ApiError(res.status, data?.message || fallbackMessage(res.status))
  }
  return data
}

function fallbackMessage(status) {
  if (status === 401) return 'Your session has expired. Please sign in again.'
  if (status === 403) return 'You do not have permission to do that.'
  if (status >= 500) return 'Server error. Please try again.'
  return `Request failed (${status})`
}
