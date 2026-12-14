import { useEffect, useRef, useState } from 'react'
import { MessageCircle, Phone, Siren } from 'lucide-react'
import { GuardDevice } from '@jgp/cap-guard'
import { sosText } from '@jgp/shared'
import { cx } from '@jgp/ui'
import { NetworkError, api, post } from '../lib/api'
import { useApp } from '../lib/app'
import { getFix } from '../lib/device'
import { enqueue, patchQueuedSos } from '../lib/queue'
import { hhmm } from './parts'

type ServerSos = { id: string; status: 'open' | 'acknowledged' | 'resolved'; level: number; deliveredAt: string | null; ackAt: string | null; ackByName: string | null; guardSafeAt: string | null; receivedAt: string }
type Gps = { lat: number; lng: number; acc: number; mock?: boolean }

const uuid = (): string => {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6]! & 0x0f) | 0x40
  b[8] = (b[8]! & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
const open = (url: string) => void GuardDevice.openUrl({ url }).catch(() => { window.location.href = url })

/**
 * Kit 12. Pressed → sent at once without waiting for GPS (E1); the fix follows. No internet → first in
 * the queue, retried every 5 s while this screen is open, call buttons always work (E2). Honest steps only.
 */
export function SosScreen() {
  const { t, boot, setView, uploadNow } = useApp()
  const clientId = useRef(uuid())
  const pressedAt = useRef(new Date().toISOString())
  const [sos, setSos] = useState<ServerSos | null>(null)
  const [noNet, setNoNet] = useState(false)
  const [gps, setGps] = useState<Gps | null>(null)
  const site = boot?.sites.find((s) => s.id === boot.duty?.siteId) ?? boot?.sites[0]
  const calls = (site?.sos ?? []).slice(0, 4)
  const sups = site?.supervisors ?? []

  // Send, then keep trying every 5 s until the server has it.
  useEffect(() => {
    let stop = false
    let queued = false
    const body = { clientId: clientId.current, at: pressedAt.current }
    void (async () => {
      while (!stop) {
        try {
          const r = await post<{ sos: ServerSos }>('/mobile/sos', body)
          if (stop) return
          setSos(r.sos); setNoNet(false)
          if (queued) await patchQueuedSos(clientId.current, null)
          return
        } catch (e) {
          if (!(e instanceof NetworkError) && !((e as { status?: number }).status! >= 500)) return
          setNoNet(true)
          if (!queued) { queued = true; await enqueue({ kind: 'sos', queuedAt: body.at, body }) }
          await new Promise((r) => setTimeout(r, 5000))
        }
      }
    })()
    void getFix().then((f) => setGps({ lat: f.lat, lng: f.lng, acc: f.acc, mock: f.mock }), () => undefined)
    return () => { stop = true; void uploadNow() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Location follows the SOS (server or queue, whichever has it).
  useEffect(() => {
    if (!gps) return
    if (sos) void post(`/mobile/sos/${sos.id}/location`, { gps }).catch(() => undefined)
    else void patchQueuedSos(clientId.current, gps)
  }, [gps, sos?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Live steps while open (light: one small request every 3 s, stops once someone is handling it).
  useEffect(() => {
    if (!sos || sos.status !== 'open') return
    const id = setInterval(() => void api<{ sos: ServerSos }>(`/mobile/sos/${sos.id}`).then((r) => setSos(r.sos)).catch(() => undefined), 3000)
    return () => clearInterval(id)
  }, [sos?.id, sos?.status]) // eslint-disable-line react-hooks/exhaustive-deps

  const safe = async () => {
    if (sos) await post(`/mobile/sos/${sos.id}/safe`, {}).catch(() => undefined)
    setView('home')
  }
  const waText = sosText({ guardName: boot?.me.name ?? '', siteName: site?.name ?? '', at: pressedAt.current, lat: gps?.lat, lng: gps?.lng })
  const wa = (phone: string) => open(`https://wa.me/${phone.replace(/\D/g, '').length === 10 ? `91${phone.replace(/\D/g, '')}` : phone.replace(/\D/g, '')}?text=${encodeURIComponent(waText)}`)

  const steps: Array<[string, string, 'ok' | 'info' | 'idle']> = [
    [t('stepSaved'), hhmm(pressedAt.current), 'ok'],
    [t('stepDelivered'), sos ? hhmm(sos.receivedAt) : t('waiting'), sos ? 'ok' : 'info'],
    [t('stepRinging'), sos?.deliveredAt ? hhmm(sos.deliveredAt) : sos ? t('waiting') : '', sos?.deliveredAt ? 'ok' : sos ? 'info' : 'idle'],
    [sos?.ackByName ? t('stepAckBy', { name: sos.ackByName }) : t('stepSeen'), sos?.ackAt ? hhmm(sos.ackAt) : sos ? t('waiting') : '', sos?.ackAt ? 'ok' : sos ? 'info' : 'idle'],
    ...(sos && !sos.ackAt ? [[sos.level >= 1 ? t('stepEscalated') : t('stepEscalate'), sos.level >= 1 ? '✓' : t('in2min'), sos.level >= 1 ? 'ok' : 'idle'] as [string, string, 'ok' | 'idle']] : []),
  ]

  return (
    <div className="flex min-h-screen flex-col bg-bad text-white">
      <div className="flex flex-col items-center gap-1 px-6 pb-4 pt-8 text-center">
        <Siren className={cx(!sos?.ackAt && 'animate-pulse')} size={64} />
        <div className="text-3xl font-extrabold">{sos ? t('sosSent') : t('sosSending')}</div>
        <div className="text-sm opacity-90">{site?.name}{gps ? ` · ${gps.lat.toFixed(4)}, ${gps.lng.toFixed(4)} ±${Math.round(gps.acc)} m` : ''}</div>
      </div>
      {noNet && !sos ? <div className="mx-4 mb-3 rounded-2xl bg-white/15 px-4 py-3 text-sm font-bold">{t('sosNoNet')}</div> : null}
      <div className="mx-4 rounded-2xl bg-white p-4 text-navy">
        {steps.map(([label, time, tone]) => (
          <div className="flex items-center gap-3 py-1.5" key={label}>
            <span className={cx('h-3 w-3 shrink-0 rounded-full', tone === 'ok' ? 'bg-ok' : tone === 'info' ? 'animate-pulse bg-info' : 'bg-slate-300')} />
            <span className="flex-1 text-sm font-bold">{label}</span>
            <span className="text-xs text-slate-500">{time}</span>
          </div>
        ))}
        {sos?.guardSafeAt ? <div className="mt-1 text-xs font-bold text-ok">{t('safeNoted')}</div> : null}
      </div>
      <div className="mt-auto grid grid-cols-2 gap-2 p-4">
        {calls.length ? <div className="col-span-2 text-[11px] font-bold uppercase tracking-wide text-white/70">{t('emergencyNumbers')}</div> : null}
        {calls.map((c) => (
          <button className="flex h-14 flex-col items-center justify-center rounded-2xl bg-white px-2 text-center text-bad active:scale-[.98]" key={c.label + c.number} onClick={() => open(`tel:${c.number.replace(/[^\d+]/g, '')}`)} type="button">
            <span className="flex items-center gap-1.5 text-sm font-extrabold"><Phone size={16} /> {c.number}</span>
            <span className="max-w-full truncate text-[10.5px] font-semibold text-slate-600">{c.label}</span>
          </button>
        ))}
        {sups.map((s) => (
          <button className="col-span-2 flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#25D366] text-sm font-extrabold text-white active:scale-[.98]" key={s.phone} onClick={() => wa(s.phone)} type="button">
            <MessageCircle size={18} /> {t('whatsappTo', { name: s.name })}
          </button>
        ))}
        <button className="col-span-2 h-12 rounded-2xl border-2 border-white/60 text-sm font-bold" onClick={() => void safe()} type="button">{t('iAmSafe')}</button>
      </div>
    </div>
  )
}
