import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Role } from '@jgp/shared'
import { api, post, tokens, tryRefresh } from './api'

export type Me = { id: string; name: string; role: Role; tenantId: string; mustChangePassword: boolean; email?: string | null; phone?: string | null; siteIds: string[] }
type LoginResult = { accessToken: string; refreshToken: string; user: Me; tenant: { id: string; name: string } }

export type Brand = { name: string; contactLine: string | null; color: string | null; logo: string | null }
/** Logo as a data URL (PNG or JPEG base64 from the API). */
export const logoSrc = (b64: string | null | undefined) => (b64 ? `data:image/${b64.startsWith('/9j') ? 'jpeg' : 'png'};base64,${b64}` : null)

type Auth = {
  me: Me | null
  agencyName: string
  brand: Brand | null
  reloadBrand: () => Promise<void>
  ready: boolean
  login: (login: string, password: string) => Promise<Me>
  logout: () => Promise<void>
  reload: () => Promise<void>
}

const Ctx = createContext<Auth | null>(null)
const AGENCY_KEY = 'jgp.agency'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null)
  const [ready, setReady] = useState(false)
  const [agencyName, setAgencyName] = useState(() => { try { return localStorage.getItem(AGENCY_KEY) ?? '' } catch { return '' } })

  const [brand, setBrand] = useState<Brand | null>(null)
  const reloadBrand = useCallback(async () => {
    try { const b = (await api<{ brand: Brand }>('/brand')).brand; setBrand(b); setAgencyName(b.name); localStorage.setItem(AGENCY_KEY, b.name) } catch { /* header keeps the saved name */ }
  }, [])
  const reload = useCallback(async () => {
    const r = await api<{ user: Me }>('/auth/me')
    setMe(r.user)
  }, [])
  useEffect(() => { if (me) void reloadBrand() }, [me?.id, reloadBrand]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    void (async () => {
      try {
        if (await tryRefresh()) await reload()
      } catch {
        tokens.clear()
      } finally {
        setReady(true)
      }
    })()
  }, [reload])

  const login = useCallback(async (login: string, password: string) => {
    const r = await post<LoginResult>('/auth/login', { login, password })
    tokens.set(r.accessToken, r.refreshToken)
    setAgencyName(r.tenant.name)
    try { localStorage.setItem(AGENCY_KEY, r.tenant.name) } catch { /* ignore */ }
    const full = await api<{ user: Me }>('/auth/me')
    setMe(full.user)
    return full.user
  }, [])

  const logout = useCallback(async () => {
    const rt = tokens.refresh()
    if (rt) await post('/auth/logout', { refreshToken: rt }).catch(() => undefined)
    tokens.clear()
    setMe(null)
  }, [])

  return <Ctx.Provider value={{ me, agencyName, brand, reloadBrand, ready, login, logout, reload }}>{children}</Ctx.Provider>
}

export function useAuth(): Auth {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth outside AuthProvider')
  return v
}
