import { K, drop, load, save } from './store'
import { monoNow } from './device'

/**
 * API client for the guard app. Access token in memory, refresh token in Preferences.
 * Every call carries X-Device-Uid (the server only accepts the guard's bound phone).
 */
const BASE = (import.meta.env.VITE_API_BASE || '/api').replace(/\/+$/, '')
/** Absolute API address, for the native alarm service (it runs outside the WebView). */
export const apiBase = () => new URL(BASE, window.location.href).href.replace(/\/+$/, '')
let access: string | null = null
let deviceUid = ''
let refreshing: Promise<boolean> | null = null

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: Record<string, unknown>) { super(message) }
}
/** fetch failed: no internet / server unreachable — the caller may queue the action. */
export class NetworkError extends Error { code = 'NETWORK' }

export const setDevice = (uid: string) => { deviceUid = uid }
export const hasSession = async () => Boolean(await load<string>(K.refresh))
export async function setTokens(a: string, r: string) { access = a; await save(K.refresh, r) }
export async function clearTokens() { access = null; await drop(K.refresh) }

async function raw(path: string, init: RequestInit): Promise<Response> {
  const headers = new Headers(init.headers)
  if (init.body) headers.set('Content-Type', 'application/json')
  if (access) headers.set('Authorization', `Bearer ${access}`)
  if (deviceUid) headers.set('X-Device-Uid', deviceUid)
  // D4: phone clock + monotonic clock at upload, so the server can put each event at its real time.
  headers.set('X-Client-Time', new Date().toISOString())
  const mono = await monoNow()
  if (mono !== null) headers.set('X-Client-Elapsed', String(mono))
  let r: Response
  try {
    // AbortController + timer, not AbortSignal.timeout(): old WebViews on cheap phones lack it.
    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(), 20_000)
    try { r = await fetch(`${BASE}${path}`, { ...init, headers, signal: ctl.signal }) } finally { clearTimeout(timer) }
  } catch {
    throw new NetworkError('Network')
  }
  // Gateway / proxy answered but the API itself is down (our API always replies with JSON).
  const json = (r.headers.get('content-type') ?? '').includes('application/json')
  if ((r.status >= 502 && r.status <= 504) || (r.status >= 500 && !json)) throw new NetworkError('Server unreachable')
  return r
}

async function refresh(): Promise<boolean> {
  const rt = await load<string>(K.refresh)
  if (!rt) return false
  refreshing ??= (async () => {
    try {
      const r = await raw('/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken: rt }) })
      if (!r.ok) { if (r.status === 401) await clearTokens(); return false }
      const j = (await r.json()) as { accessToken: string; refreshToken: string }
      await setTokens(j.accessToken, j.refreshToken)
      return true
    } finally { refreshing = null }
  })()
  return refreshing
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!access && path !== '/auth/login') await refresh()
  let r = await raw(path, init)
  if (r.status === 401 && path !== '/auth/login' && (await refresh())) r = await raw(path, init)
  const body = (await r.json().catch(() => ({}))) as { code?: string; message?: string; details?: Record<string, unknown> }
  if (!r.ok) throw new ApiError(r.status, body.code ?? 'ERROR', body.message ?? `Request failed (${r.status})`, body.details)
  return body as T
}
export const post = <T>(path: string, data: unknown) => api<T>(path, { method: 'POST', body: JSON.stringify(data) })
