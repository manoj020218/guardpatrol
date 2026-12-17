import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { App as CapApp } from '@capacitor/app'
import { Network } from '@capacitor/network'
import { Capacitor } from '@capacitor/core'
import { PushNotifications } from '@capacitor/push-notifications'
import { checkGeofence, faceScorePct, makeT, type Lang, type StringKey } from '@jgp/shared'
import { GuardDevice } from '@jgp/cap-guard'
import { ApiError, NetworkError, api, apiBase, clearTokens, hasSession, post, setDevice, setTokens } from './api'
import { captureFace, getDevice, getFix, getGpsStatus, monoNow } from './device'
import { enqueue, flushQueue, getQueue } from './queue'
import { K, drop, load, save } from './store'
import type { Boot, Duty } from './types'

export type View = 'home' | 'history' | 'menu' | 'round' | 'incident' | 'sos' | 'handover'
export type Staff = { name: string; role: 'supervisor' | 'agency_admin' }
export type Busy = null | 'gps' | 'face' | 'send'
export type Result =
  | { ok: true; kind: 'in' | 'out'; at: string; faceScore: number; distanceM: number; acc: number; offline: boolean; workedMin: number | null }
  | { ok: false; message: string; kind?: 'in' | 'out' | 'enrol' }

type Ctx = {
  lang: Lang; setLang: (l: Lang) => void; t: (k: StringKey, vars?: Record<string, string | number>) => string
  phase: 'starting' | 'login' | 'ready'; boot: Boot | null; noticeSeen: string | null; ackNotice: (at: string) => Promise<void>; online: boolean; pending: number; gpsAcc: number | null; gpsOn: boolean | null
  view: View; setView: (v: View) => void; busy: Busy; result: Result | null; clearResult: () => void
  loginError: string | null; deviceModel: string
  /** Set when a supervisor / admin uses this phone (SOS alarm mode). */
  staff: Staff | null
  login: (mobile: string, pin: string) => Promise<void>; loginStaff: (login: string, password: string) => Promise<void>; logout: () => Promise<void>
  startWatch: () => Promise<void>
  refresh: () => Promise<void>; enrol: () => Promise<void>; startDuty: () => Promise<void>; endDuty: () => Promise<void>; uploadNow: () => Promise<void>
}
const C = createContext<Ctx | null>(null)
export const useApp = () => useContext(C)!

const CODE_TO_KEY: Record<string, StringKey> = {
  FACE_NO_MATCH: 'errFaceNoMatch', GPS_MOCK: 'errMock', GPS_WEAK: 'weakGps', LOCATION_OFF: 'errLocationOff', PERMISSION_DENIED: 'errPermission',
  TIMEOUT: 'weakGps', DEVICE_NOT_ALLOWED: 'errDevice', DEVICE_PENDING: 'devicePending', DEVICE_REQUIRED: 'errDevice', LOGIN_FAILED: 'errLogin', NETWORK: 'errNetwork',
  FACE_NOT_APPROVED: 'errNotApproved', ALREADY_ON_DUTY: 'errAlreadyOn', CANCELLED: 'errFaceCancelled', LIVENESS_TIMEOUT: 'errFaceCancelled',
  EMBEDDING_FAILED: 'errFaceCancelled', NO_SITE: 'noSiteText', VALIDATION: 'errLogin',
}
const codeOf = (e: unknown): string => (e instanceof NetworkError ? 'NETWORK' : (e as { code?: unknown })?.code && typeof (e as { code: unknown }).code === 'string' ? (e as { code: string }).code : 'ERROR')
/** uuid v4. crypto.randomUUID() needs Chrome 92+; old phone WebViews only have getRandomValues. */
const uuid = (): string => {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6]! & 0x0f) | 0x40
  b[8] = (b[8]! & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

const isNativeApp = () => Capacitor.isNativePlatform()

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('hi')
  const tr = useMemo(() => makeT(lang), [lang])
  const t = useCallback((k: StringKey, vars?: Record<string, string | number>) => Object.entries(vars ?? {}).reduce((s, [a, b]) => s.replace(`{${a}}`, String(b)), tr(k) as string), [tr])
  const [phase, setPhase] = useState<Ctx['phase']>('starting')
  const [boot, setBoot] = useState<Boot | null>(null)
  const [online, setOnline] = useState(true)
  const [pending, setPending] = useState(0)
  const [gpsAcc, setGpsAcc] = useState<number | null>(null)
  const [gpsOn, setGpsOn] = useState<boolean | null>(null)
  /** Location switch only (no fix → no battery). An old accuracy reading is dropped so it never looks live. */
  const checkGps = useCallback(async () => { const s = await getGpsStatus(); if (s) { setGpsOn(s.locationOn); setGpsAcc(null) } }, [])
  const [view, setView] = useState<View>('home')
  const [busy, setBusy] = useState<Busy>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [loginError, setLoginError] = useState<string | null>(null)
  const [deviceModel, setDeviceModel] = useState('')
  const [active, setActive] = useState(true)
  const [staff, setStaff] = useState<Staff | null>(null)
  const template = useRef<number[] | null>(null)
  const [noticeSeen, setNoticeSeen] = useState<string | null>(null)
  const ackNotice = useCallback(async (at: string) => {
    setNoticeSeen(at); await save(K.noticeSeen, at)
    try { await post('/mobile/notice/seen', { at }) } catch { /* offline: sent again on the next refresh */ }
  }, [])

  const errText = useCallback((e: unknown) => {
    const code = codeOf(e)
    if (code === 'OUTSIDE_SITE') {
      const m = (e as ApiError).details?.distanceM ?? (e as { distanceM?: number }).distanceM
      return t('errOutside', { m: String(m ?? '?') })
    }
    const key = CODE_TO_KEY[code]
    return key ? t(key) : t('errGeneric')
  }, [t])

  const setLang = (l: Lang) => { setLangState(l); void save(K.lang, l) }
  const countPending = async () => setPending((await getQueue()).length)
  const keepBoot = async (b: Boot) => { setBoot(b); await save(K.boot, b) }

  const toLogin = useCallback(async (message: string | null) => {
    await clearTokens(); await drop(K.boot); await drop(K.template)
    await GuardDevice.stopDutyWatch().catch(() => undefined)
    if (await load<Staff>(K.staff)) { await GuardDevice.stopSosWatch().catch(() => undefined); await drop(K.staff) }
    template.current = null; setBoot(null); setStaff(null); setLoginError(message); setView('home'); setPhase('login')
  }, [])

  /** Bootstrap from the server; keeps the approved face template on the phone for offline duty. */
  const refresh = useCallback(async () => {
    if (await load<Staff>(K.staff)) {
      // Supervisor mode: only check the login is still valid.
      try { await api('/auth/me') } catch (e) { if (e instanceof ApiError && e.status === 401) await toLogin(null) }
      return
    }
    try {
      const b = await api<Boot & { ok: true }>('/mobile/bootstrap')
      await keepBoot(b)
      // OK tapped while offline: tell the server now.
      if (b.notice && b.notice.at === (await load<string>(K.noticeSeen))) void post('/mobile/notice/seen', { at: b.notice.at }).catch(() => undefined)
      if (b.face.state === 'approved') {
        const tpl = await api<{ embedding: number[] }>('/mobile/face/template')
        template.current = tpl.embedding
        await save(K.template, tpl.embedding)
      } else { template.current = null; await drop(K.template) }
    } catch (e) {
      const c = codeOf(e)
      if (c === 'DEVICE_NOT_ALLOWED' || c === 'ACCOUNT_INACTIVE' || (e instanceof ApiError && e.status === 401)) await toLogin(errText(e))
      else if (!(e instanceof NetworkError)) throw e
    }
  }, [errText, toLogin])

  const sync = useCallback(async () => {
    const r = await flushQueue().catch(() => ({ sent: 0, dropped: 0 }))
    await countPending()
    if (r.sent || r.dropped) await refresh().catch(() => undefined)
  }, [refresh])

  // Start-up: phone id, language, cached state, then talk to the server.
  useEffect(() => {
    void (async () => {
      const d = await getDevice()
      setDevice(d.deviceUid); setDeviceModel(d.model)
      const l = await load<Lang>(K.lang); if (l) setLangState(l)
      setNoticeSeen(await load<string>(K.noticeSeen))
      const st = await Network.getStatus(); setOnline(st.connected)
      void checkGps()
      await countPending()
      if (!(await hasSession())) return setPhase('login')
      const st0 = await load<Staff>(K.staff)
      if (st0) {
        setStaff(st0); setPhase('ready')
        void refresh()
        // E4: make sure the alarm runs (e.g. after the app was updated or Android stopped it).
        void GuardDevice.sosWatchStatus().then((w) => { if (!w.on) void startWatchRef.current() }).catch(() => undefined)
        return
      }
      const cached = await load<Boot>(K.boot)
      template.current = await load<number[]>(K.template)
      if (cached) { setBoot(cached); setPhase('ready') }
      try { await refresh(); setPhase((p) => (p === 'login' ? p : 'ready')); await sync() } catch { if (!cached) await toLogin(null) }
      if (!cached && !(await load<Boot>(K.boot))) await toLogin(t('errNeedOnline'))
    })()
    const subs = [
      Network.addListener('networkStatusChange', (s) => { setOnline(s.connected); if (s.connected) void sync() }),
      CapApp.addListener('resume', () => { void sync(); void refresh().catch(() => undefined); void checkGps() }),
      CapApp.addListener('appStateChange', (s) => setActive(s.isActive)),
    ]
    return () => { subs.forEach((p) => void p.then((h) => h.remove())) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Duty watch (wake-up alarm + phone-off alert): on while on duty, off otherwise. Needs the server once for its key.
  const dutyId = boot?.duty && !boot.duty.id.startsWith('local-') ? boot.duty.id : null
  useEffect(() => {
    if (staff || phase !== 'ready') return
    void (async () => {
      try {
        const w = await GuardDevice.dutyWatchOn()
        if (dutyId && !w.on) {
          const r = await post<{ token: string }>('/mobile/duty/watch', {})
          await GuardDevice.startDutyWatch({ baseUrl: apiBase(), token: r.token })
        } else if (!dutyId && w.on) await GuardDevice.stopDutyWatch()
      } catch { /* offline: tried again on the next refresh */ }
    })()
  }, [dutyId, staff, phase, boot])

  // Backup retry: the API may come back without any network change on the phone.
  // Battery: only while something waits to upload, the phone is online and the app is on screen.
  useEffect(() => {
    if (!pending || !online || !active) return
    const id = setInterval(() => void sync(), 60_000)
    return () => clearInterval(id)
  }, [pending, online, active, sync])

  // Push (Firebase): site / shift change reaches the phone with the app closed. Guards only, once logged in.
  const guardId = boot?.me.id ?? null
  useEffect(() => {
    if (!__PUSH__ || staff || phase !== 'ready' || !guardId || !isNativeApp()) return
    const subs = [
      PushNotifications.addListener('registration', (r) => {
        void (async () => {
          const last = await load<string>(K.pushToken)
          if (last === `${guardId}:${r.value}`) return
          try { await post('/mobile/push-token', { token: r.value }); await save(K.pushToken, `${guardId}:${r.value}`) } catch { /* offline: sent on the next start */ }
        })()
      }),
      // App open: fetch the change now (the card with sound shows itself).
      PushNotifications.addListener('pushNotificationReceived', () => { void refresh().catch(() => undefined) }),
      PushNotifications.addListener('pushNotificationActionPerformed', () => { void refresh().catch(() => undefined) }),
    ]
    void (async () => {
      try {
        let p = await PushNotifications.checkPermissions()
        if (p.receive === 'prompt' || p.receive === 'prompt-with-rationale') p = await PushNotifications.requestPermissions()
        if (p.receive !== 'granted') return
        await PushNotifications.createChannel({ id: 'duty_changes', name: 'Duty changes', description: 'Your site or shift was changed', importance: 5, visibility: 1, vibration: true })
        await PushNotifications.register()
      } catch { /* no Google Play services: the app still checks on open */ }
    })()
    return () => { subs.forEach((p) => void p.then((h) => h.remove())) }
  }, [staff, phase, guardId, refresh])

  // Site / shift change from the admin reaches an open app within a few minutes (no push service).
  useEffect(() => {
    if (staff || phase !== 'ready' || !online || !active) return
    const id = setInterval(() => void refresh().catch(() => undefined), 3 * 60_000)
    return () => clearInterval(id)
  }, [staff, phase, online, active, refresh])

  // Volume Up pressed 3 times (MainActivity) → SOS screen, same as holding the button. Guards only, once set up.
  useEffect(() => {
    const on = () => {
      if (staff || phase !== 'ready' || !boot || boot.face.state !== 'approved' || !boot.sites.length || view === 'sos') return
      navigator.vibrate?.(400)
      setResult(null)
      setView('sos')
    }
    window.addEventListener('jgpVolumeSos', on)
    return () => window.removeEventListener('jgpVolumeSos', on)
  }, [staff, phase, boot, view])

  // Android back button: back to home, or leave the app from home.
  useEffect(() => {
    const h = CapApp.addListener('backButton', () => {
      if (result) setResult(null)
      else if (view !== 'home') setView('home')
      else void CapApp.minimizeApp()
    })
    return () => { void h.then((x) => x.remove()) }
  }, [view, result])

  const login = async (mobile: string, pin: string) => {
    setLoginError(null); setBusy('send')
    try {
      const d = await getDevice()
      const r = await post<{ accessToken: string; refreshToken: string; user: { role: string } }>('/auth/login', { login: mobile.replace(/\s+/g, ''), pin, deviceUid: d.deviceUid, deviceModel: d.model })
      if (r.user.role !== 'guard') { setLoginError(t('errLogin')); return }
      await setTokens(r.accessToken, r.refreshToken)
      await save(K.lastLogin, new Date().toISOString())
      await refresh()
      setView('home'); setPhase('ready')
    } catch (e) { setLoginError(errText(e)) } finally { setBusy(null) }
  }

  /** Supervisor / admin: register this phone for the SOS alarm and start the background service. */
  const startWatch = async () => {
    const d = await getDevice()
    const r = await post<{ token: string }>('/sos/watch', { deviceUid: d.deviceUid })
    await GuardDevice.startSosWatch({ baseUrl: apiBase(), token: r.token })
  }
  const startWatchRef = useRef(startWatch)
  startWatchRef.current = startWatch

  const loginStaff = async (login: string, password: string) => {
    setLoginError(null); setBusy('send')
    try {
      const d = await getDevice()
      const r = await post<{ accessToken: string; refreshToken: string; user: { role: string; name: string } }>('/auth/login', { login: login.trim(), password, deviceUid: d.deviceUid, deviceModel: d.model })
      if (r.user.role !== 'supervisor' && r.user.role !== 'agency_admin') { setLoginError(t('errStaffOnly')); return }
      await setTokens(r.accessToken, r.refreshToken)
      const st: Staff = { name: r.user.name, role: r.user.role }
      await save(K.staff, st)
      setStaff(st)
      await startWatch().catch(() => undefined)
      setView('home'); setPhase('ready')
    } catch (e) { setLoginError(errText(e)) } finally { setBusy(null) }
  }

  const logout = async () => {
    if (staff) { try { await api('/sos/watch', { method: 'DELETE' }) } catch { /* offline */ } }
    try { await post('/auth/logout', { refreshToken: (await load<string>(K.refresh)) ?? '' }) } catch { /* offline: still log out here */ }
    await toLogin(null)
  }

  const enrol = async () => {
    setBusy('face')
    try {
      const f = await captureFace({ enrol: true, lang })
      setBusy('send')
      await post('/mobile/face/enrol', { captures: [f.embedding], liveness: 'blink', ...(f.thumbnails?.length ? { thumbs: f.thumbnails.slice(0, 3) } : {}) })
      await refresh()
    } catch (e) { setResult({ ok: false, kind: 'enrol', message: errText(e) }) } finally { setBusy(null) }
  }

  /** Same rules as the server, run on the phone first (so offline duty is checked too). */
  const punch = async (kind: 'in' | 'out') => {
    if (!boot) return
    const site = kind === 'out' && boot.duty ? boot.sites.find((s) => s.id === boot.duty!.siteId) ?? boot.sites[0] : boot.sites[0]
    if (!site) return setResult({ ok: false, kind, message: t('noSiteText') })
    const ref = template.current ?? (await load<number[]>(K.template))
    if (!ref) return setResult({ ok: false, kind, message: t('errNotApproved') })
    try {
      setBusy('gps')
      const fix = await getFix()
      setGpsAcc(fix.acc); setGpsOn(true)
      const geo = checkGeofence(fix, site)
      if (!geo.ok && !(kind === 'out' && geo.code === 'OUTSIDE_SITE')) throw Object.assign(new Error(geo.code), { code: geo.code, distanceM: geo.distanceM })
      setBusy('face')
      const face = await captureFace({ reference: ref, lang })
      const score = faceScorePct(face.embedding, ref)
      if (score < boot.agency.faceThreshold) throw Object.assign(new Error('FACE_NO_MATCH'), { code: 'FACE_NO_MATCH' })
      setBusy('send')
      const mono = await monoNow()
      const body = { clientEventId: uuid(), at: new Date().toISOString(), ...(mono !== null ? { elapsed: mono } : {}), ...(kind === 'in' ? { siteId: site.id } : {}), gps: { lat: fix.lat, lng: fix.lng, acc: fix.acc, mock: fix.mock }, faceScore: score }
      const path = kind === 'in' ? 'checkin' : 'checkout'
      let duty: Duty | null = null
      let offline = false
      try {
        duty = (await post<{ attendance: Duty }>(`/mobile/duty/${path}`, body)).attendance
      } catch (e) {
        if (!(e instanceof NetworkError)) throw e
        offline = true
        await enqueue({ kind: path, queuedAt: new Date().toISOString(), body })
        await countPending()
      }
      const now = body.at
      if (offline) {
        // Optimistic local state until the queue uploads.
        const p = { at: now, method: 'face' as const, faceScore: score, distanceM: geo.distanceM, acc: fix.acc, offline: true, flags: [], manualByName: null }
        duty = kind === 'in'
          ? { id: `local-${body.clientEventId}`, siteId: site.id, shiftDate: now.slice(0, 10), status: 'on_duty', in: p, out: null, workedMin: null }
          : { ...(boot.duty as Duty), status: 'completed', out: p, workedMin: boot.duty?.in ? Math.round((Date.parse(now) - Date.parse(boot.duty.in.at)) / 60_000) : null }
      }
      await keepBoot({ ...boot, duty: duty && duty.status === 'on_duty' ? duty : null })
      setResult({ ok: true, kind, at: now, faceScore: score, distanceM: geo.distanceM, acc: fix.acc, offline, workedMin: duty?.workedMin ?? null })
    } catch (e) {
      setResult({ ok: false, kind, message: errText(e) })
    } finally { setBusy(null) }
  }

  const value: Ctx = {
    lang, setLang, t, phase, boot, noticeSeen, ackNotice, online, pending, gpsAcc, gpsOn, view, setView, busy, result, clearResult: () => setResult(null), loginError, deviceModel,
    staff, login, loginStaff, logout, startWatch, refresh: () => refresh().catch(() => undefined), enrol, startDuty: () => punch('in'), endDuty: () => punch('out'), uploadNow: sync,
  }
  return <C.Provider value={value}>{children}</C.Provider>
}
