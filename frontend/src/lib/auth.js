// Simple JWT auth store and helpers
const API_BASE_INPUT = import.meta.env.VITE_API_BASE || 'http://localhost:8000/api'
let API_ROOT
try {
  API_ROOT = new URL(API_BASE_INPUT, window.location.origin).toString().replace(/\/$/, '')
} catch {
  API_ROOT = 'http://localhost:8000/api'
}

const storage = window.localStorage
const AUTH_EVENT = 'auth:changed'

function emitAuthChanged() {
  window.dispatchEvent(new CustomEvent(AUTH_EVENT))
}

export function onAuthChange(handler) {
  window.addEventListener(AUTH_EVENT, handler)
  return () => window.removeEventListener(AUTH_EVENT, handler)
}

export function setTokens({ access, refresh }) {
  if (access) storage.setItem('access_token', access)
  if (refresh) storage.setItem('refresh_token', refresh)
  emitAuthChanged()
}

export function clearTokens() {
  storage.removeItem('access_token')
  storage.removeItem('refresh_token')
  emitAuthChanged()
}

export function getAccessToken() {
  return storage.getItem('access_token') || ''
}

export function getRefreshToken() {
  return storage.getItem('refresh_token') || ''
}

export function isAuthenticated() {
  return !!getAccessToken()
}

export async function login(username, password) {
  const res = await fetch(`${API_ROOT}/token/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data?.detail || 'Invalid credentials')
  }
  const { access, refresh } = data
  setTokens({ access, refresh })
  return { access, refresh }
}

export async function refreshWithToken(refreshToken) {
  const res = await fetch(`${API_ROOT}/token/refresh/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh: refreshToken }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    // Refresh failed: clear tokens
    clearTokens()
    const err = new Error(data?.detail || 'Token refresh failed')
    err.status = res.status
    throw err
  }
  const { access, refresh } = data
  setTokens({ access, refresh })
  return { access, refresh }
}

export function logout() {
  clearTokens()
}

