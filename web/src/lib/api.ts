/**
 * Small fetch wrapper. Access token lives in memory; the refresh token in localStorage so a
 * reload keeps the user logged in. On TOKEN_INVALID it refreshes once and retries.
 */
const RT_KEY = 'jgp.rt'
let accessToken: string | null = null
let refreshing: Promise<boolean> | null = null

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public errors?: Array<{ path: string; message: string }>) {
    super(message)
  }
}

export const tokens = {
  set(access: string, refresh: string) {
    accessToken = access
    try { localStorage.setItem(RT_KEY, refresh) } catch { /* private mode: session-only login */ }
  },
  clear() {
    accessToken = null
    try { localStorage.removeItem(RT_KEY) } catch { /* ignore */ }
  },
  refresh(): string | null {
    try { return localStorage.getItem(RT_KEY) } catch { return null }
  },
}

async function raw(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers)
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`)
  return fetch(`/api${path}`, { ...init, headers })
}

export async function tryRefresh(): Promise<boolean> {
  const rt = tokens.refresh()
  if (!rt) return false
  refreshing ??= (async () => {
    try {
      const r = await fetch('/api/auth/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: rt }) })
      if (!r.ok) { tokens.clear(); return false }
      const j = (await r.json()) as { accessToken: string; refreshToken: string }
      tokens.set(j.accessToken, j.refreshToken)
      return true
    } catch {
      return false
    } finally {
      refreshing = null
    }
  })()
  return refreshing
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  let r = await raw(path, init)
  if (r.status === 401 && path !== '/auth/login' && (await tryRefresh())) r = await raw(path, init)
  const body = (await r.json().catch(() => ({}))) as { ok?: boolean; code?: string; message?: string; errors?: Array<{ path: string; message: string }> }
  if (!r.ok) throw new ApiError(r.status, body.code ?? 'ERROR', body.message ?? `Request failed (${r.status})`, body.errors)
  return body as T
}

export const post = <T>(path: string, data: unknown) => api<T>(path, { method: 'POST', body: JSON.stringify(data) })
export const patch = <T>(path: string, data: unknown) => api<T>(path, { method: 'PATCH', body: JSON.stringify(data) })

/** Download a file from the API (Excel / text exports) with the user's login, then save it. */
export async function download(path: string, filename: string): Promise<void> {
  let r = await raw(path)
  if (r.status === 401 && (await tryRefresh())) r = await raw(path)
  if (!r.ok) {
    const body = (await r.json().catch(() => ({}))) as { code?: string; message?: string }
    throw new ApiError(r.status, body.code ?? 'ERROR', body.message ?? `Download failed (${r.status})`)
  }
  const url = URL.createObjectURL(await r.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** A picked file as base64 (no data: prefix), for JSON uploads. */
export function fileBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader()
    fr.onload = () => resolve(String(fr.result).split(',')[1] ?? '')
    fr.onerror = () => reject(fr.error)
    fr.readAsDataURL(file)
  })
}

/** Logged-in fetch of a file (incident photo / voice) as an object URL for <img> / <audio>. */
export async function blobUrl(path: string): Promise<string> {
  let r = await raw(path)
  if (r.status === 401 && (await tryRefresh())) r = await raw(path)
  if (!r.ok) throw new ApiError(r.status, 'ERROR', `Could not load file (${r.status})`)
  return URL.createObjectURL(await r.blob())
}
