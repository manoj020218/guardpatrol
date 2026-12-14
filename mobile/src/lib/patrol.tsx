import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { App as CapApp } from '@capacitor/app'
import { NetworkError, api, post } from './api'
import { useApp } from './app'
import { faceScorePct } from '@jgp/shared'
import { captureFace, getFix, monoNow, scanQr } from './device'
import { enqueue } from './queue'
import { K, load, save } from './store'
import type { GpsFix } from '@jgp/cap-guard'

export type Stop = { checkpointId: string; code: string; name: string; mandatory: boolean; critical: boolean; done: boolean }
export type Round = { id: string; routeName: string; dueAt: string; endsAt: string; graceMin: number; random: boolean; ordered: boolean; status: string; open?: boolean; stops: Stop[]; done: number; total: number }
type Cp = { id: string; code: string; name: string; critical: boolean; indoor: boolean }
export type ScanAnswer =
  | { result: 'ok'; already: boolean; checkpoint: Cp; distanceM: number; acc: number; flags: string[]; onTime?: boolean; round: Round | null; faceCheck?: boolean }
  | { result: 'weak'; checkpoint: Cp; acc: number; needAcc: number; distanceM: number }
  | { result: 'far'; checkpoint: Cp; distanceM: number; allowedM: number; acc: number }
  | { result: 'wrong'; reason: 'WRONG_SITE_QR' | 'REVOKED_QR' | 'UNKNOWN_QR'; checkpoint?: { code: string; name: string }; otherSite?: string | null }
  | { result: 'mock'; checkpoint: Cp }
  | { result: 'review'; checkpoint: Cp; distanceM: number; acc: number }
  | { result: 'offline'; at: string }
  | { result: 'error'; message: string }

type Ctx = {
  rounds: Round[]; current: Round | null; next: Round | null; nextStop: Stop | null; loaded: boolean
  reload: () => Promise<void>; scan: () => Promise<void>; answer: ScanAnswer | null; closeAnswer: () => void; saveForReview: () => Promise<void>
  /** Kit 9: random face check asked by the server at this scan. */
  faceAsk: FaceAsk | null; runFaceCheck: (skip?: boolean) => Promise<void>
}
export type FaceAsk = { clientId: string; state: 'ask' | 'busy' | 'ok' | 'nomatch' }
const C = createContext<Ctx | null>(null)
export const usePatrol = () => useContext(C)!

const uuid = (): string => {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6]! & 0x0f) | 0x40
  b[8] = (b[8]! & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
const isLive = (r: Round, now: number) => Date.parse(r.dueAt) - r.graceMin * 60_000 <= now && now <= Date.parse(r.endsAt)
const finished = (r: Round) => ['completed', 'late', 'partial', 'missed', 'cancelled'].includes(r.status)

/** M3 patrol on the phone: rounds of the duty site, live QR scan, results 8a–8d. */
export function PatrolProvider({ children }: { children: ReactNode }) {
  const { boot, online, t, setView, lang } = useApp()
  const onDuty = Boolean(boot?.duty)
  const [rounds, setRounds] = useState<Round[]>([])
  const [loaded, setLoaded] = useState(false)
  const [answer, setAnswer] = useState<ScanAnswer | null>(null)
  const [faceAsk, setFaceAsk] = useState<FaceAsk | null>(null)
  const [active, setActive] = useState(true)
  const [, tick] = useState(0)
  const last = useRef<{ token: string; fix: GpsFix } | null>(null)
  const busy = useRef(false)

  const reload = useCallback(async () => {
    if (!onDuty) { setRounds([]); return }
    try {
      const r = await api<{ rounds: Round[] }>('/mobile/patrol')
      setRounds(r.rounds); setLoaded(true)
      await save(K.patrol, r.rounds)
    } catch {
      const cached = await load<Round[]>(K.patrol)
      if (cached) setRounds(cached)
      setLoaded(true)
    }
  }, [onDuty])

  // Battery: refresh only while on duty AND the app is on screen; a 1-minute clock for "min left".
  useEffect(() => { void reload() }, [reload])
  useEffect(() => {
    const h = CapApp.addListener('appStateChange', (s) => { setActive(s.isActive); if (s.isActive) void reload() })
    return () => { void h.then((x) => x.remove()) }
  }, [reload])
  useEffect(() => {
    if (!onDuty || !active) return
    const clock = setInterval(() => tick((n) => n + 1), 60_000)
    const refresh = online ? setInterval(() => void reload(), 3 * 60_000) : null
    return () => { clearInterval(clock); if (refresh) clearInterval(refresh) }
  }, [onDuty, active, online, reload])

  // Android back on a scan result → home (the app's own handler only knows its views).
  useEffect(() => {
    if (!answer) return
    const h = CapApp.addListener('backButton', () => setAnswer(null))
    return () => { void h.then((x) => x.remove()) }
  }, [answer])

  const now = Date.now()
  const current = rounds.find((r) => isLive(r, now) && !finished(r)) ?? rounds.find((r) => isLive(r, now)) ?? null
  const next = rounds.find((r) => Date.parse(r.dueAt) - r.graceMin * 60_000 > now) ?? null
  const nextStop = current ? (current.ordered ? current.stops.find((s) => !s.done) : current.stops.find((s) => !s.done && s.mandatory) ?? current.stops.find((s) => !s.done)) ?? null : null

  const send = useCallback(async (token: string, fix: GpsFix, saveForReview: boolean) => {
    const mono = await monoNow()
    const body = { clientId: uuid(), token, at: new Date().toISOString(), ...(mono !== null ? { elapsed: mono } : {}), gps: { lat: fix.lat, lng: fix.lng, acc: fix.acc, mock: fix.mock }, ...(saveForReview ? { saveForReview: true as const } : {}) }
    try {
      const a = await post<ScanAnswer>('/mobile/scans', body)
      setAnswer(a)
      if (a.result === 'ok' && a.faceCheck) setFaceAsk({ clientId: body.clientId, state: 'ask' })
      if (a.result === 'ok' && a.round) setRounds((rs) => rs.map((r) => (r.id === a.round!.id ? a.round! : r)))
    } catch (e) {
      if (e instanceof NetworkError) {
        await enqueue({ kind: 'scan', queuedAt: body.at, body: { ...body, saveForReview: true } })
        // D1: offline round — tick the checkpoint on the phone now; the server confirms when the scan uploads.
        const code = token.split('.')[1]
        if (code) {
          setRounds((rs) => {
            const next = rs.map((r) => (r.open !== false && isLive(r, Date.now()) && r.stops.some((s) => s.code === code && !s.done)
              ? { ...r, stops: r.stops.map((s) => (s.code === code ? { ...s, done: true } : s)), done: r.done + 1 } : r))
            void save(K.patrol, next)
            return next
          })
        }
        setAnswer({ result: 'offline', at: body.at })
      } else setAnswer({ result: 'error', message: (e as { code?: string }).code === 'NOT_ON_DUTY' ? t('startDuty') : t('errGeneric') })
    }
  }, [t])

  /** GPS starts with the camera, so the fix is usually ready by the time the QR is read. */
  const scan = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    try {
      const fixP = getFix().then((f) => ({ ok: true as const, f }), (e) => ({ ok: false as const, e }))
      let token: string
      try {
        token = (await scanQr({ hint: t('scanHint'), sub: nextStop ? `${t('nextCheckpoint')}: ${nextStop.code} · ${nextStop.name}` : undefined, cancelLabel: t('cancel'), torchLabel: t('torchLight'), timeoutMs: 60_000 })).value
      } catch (e) {
        const code = (e as { code?: string }).code
        if (code === 'TIMEOUT') setAnswer({ result: 'error', message: t('scanTimeout') })
        else if (code === 'PERMISSION_DENIED') setAnswer({ result: 'error', message: t('errPermission') })
        return
      }
      const fx = await fixP
      if (!fx.ok) {
        const code = (fx.e as { code?: string }).code
        setAnswer({ result: 'error', message: code === 'LOCATION_OFF' ? t('errLocationOff') : code === 'PERMISSION_DENIED' ? t('errPermission') : t('weakGps') })
        return
      }
      last.current = { token, fix: fx.f }
      await send(token, fx.f, false)
    } finally { busy.current = false }
  }, [nextStop, send, t])

  const saveForReview = useCallback(async () => { if (last.current) await send(last.current.token, last.current.fix, true) }, [send])
  const closeAnswer = useCallback(() => { setAnswer(null); setFaceAsk(null); setView('home') }, [setView])

  /** Kit 9: face matched on the phone against the guard's own template; the score goes to the server (queued if offline). */
  const runFaceCheck = useCallback(async (skip = false) => {
    if (!faceAsk) return
    const ref = await load<number[]>(K.template)
    let res: { score?: number; cancelled?: boolean } = { cancelled: true }
    if (!skip && ref) {
      setFaceAsk({ ...faceAsk, state: 'busy' })
      try { res = { score: faceScorePct((await captureFace({ reference: ref, lang })).embedding, ref) } } catch { res = { cancelled: true } }
    }
    const ok = res.score != null && res.score >= (boot?.agency.faceThreshold ?? 70)
    try { await post(`/mobile/scans/${faceAsk.clientId}/face`, res) } catch (e) {
      if (e instanceof NetworkError) await enqueue({ kind: 'face', queuedAt: new Date().toISOString(), body: { clientId: faceAsk.clientId, ...res } })
    }
    setFaceAsk(skip || res.cancelled ? null : { ...faceAsk, state: ok ? 'ok' : 'nomatch' })
  }, [faceAsk, lang, boot])

  return <C.Provider value={{ rounds, current, next, nextStop, loaded, reload, scan, answer, closeAnswer, saveForReview, faceAsk, runFaceCheck }}>{children}</C.Provider>
}
