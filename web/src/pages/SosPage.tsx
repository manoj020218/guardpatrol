import { useEffect, useRef, useState } from 'react'
import { Check, ClipboardList, MapPin, Phone, Siren, Volume2, X } from 'lucide-react'
import { Button, Card, EmptyState, MapView, PageHead, StatusBadge, cx } from '@jgp/ui'
import { api, post } from '../lib/api'
import { useApi } from '../lib/useApi'
import { FormError } from './FormError'
import type { Site } from './types'

export type SosRow = {
  id: string; siteId: string; siteName: string; guardName: string | null; guardPhone: string | null; at: string; offline: boolean
  lat: number | null; lng: number | null; acc: number | null; status: 'open' | 'acknowledged' | 'resolved'; level: number
  ackAt: string | null; ackByName: string | null; resolvedNote: string | null; resolvedByName: string | null; guardSafeAt: string | null
  events: Array<{ kind: string; at: string; byName: string | null; note: string | null }>
}
type HandoverRow = { id: string; siteId: string; fromName: string | null; toName: string | null; notes: string | null; checklist: string[]; stats: { roundsDone: number; roundsTotal: number; incidents: number; minutes: number } | null; at: string; seenAt: string | null }

const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' })
const hm = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' })
const EVENT: Record<string, string> = {
  raised: 'SOS pressed', delivered: 'Alarm delivered', location: 'Location', guard_safe: 'Guard pressed "I am safe"', acknowledged: 'Acknowledged',
  escalated_admin: 'Escalated to agency admin', escalated_client: 'Client informed', whatsapp: 'WhatsApp', resolved: 'Resolved',
}
const STATUS = { open: ['Open', 'bad'], acknowledged: ['Being handled', 'warn'], resolved: ['Resolved', 'ok'] } as const
const CHECK: Record<string, string> = { keysHanded: 'Keys handed', registerSigned: 'Register signed', torch: 'Torch', uniform: 'Uniform' }

/** Siren with Web Audio (no file). Browsers allow sound only after the user has clicked the page once. */
function useSiren(on: boolean) {
  const ctx = useRef<AudioContext | null>(null)
  const [blocked, setBlocked] = useState(false)
  useEffect(() => {
    const unlock = () => { ctx.current ??= new AudioContext(); void ctx.current.resume().then(() => setBlocked(false)) }
    window.addEventListener('pointerdown', unlock)
    return () => window.removeEventListener('pointerdown', unlock)
  }, [])
  useEffect(() => {
    if (!on) return
    ctx.current ??= new AudioContext()
    const c = ctx.current
    if (c.state !== 'running') { setBlocked(true); void c.resume().then(() => setBlocked(c.state !== 'running')) }
    const osc = c.createOscillator()
    const gain = c.createGain()
    gain.gain.value = 0.25
    osc.type = 'square'
    osc.connect(gain).connect(c.destination)
    osc.start()
    let hi = false
    const id = setInterval(() => { hi = !hi; osc.frequency.setValueAtTime(hi ? 960 : 640, c.currentTime) }, 450)
    return () => { clearInterval(id); osc.stop(); osc.disconnect() }
  }, [on])
  return blocked
}

/**
 * Kit S2 on the web: while the dashboard is open, a new SOS takes the whole screen with a siren
 * (same long-poll as the phone alarm). Acknowledge here stops every phone too.
 */
export function SosAlarm() {
  const [alarms, setAlarms] = useState<Array<{ id: string }>>([])
  const [rows, setRows] = useState<SosRow[]>([])
  const [hidden, setHidden] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  useEffect(() => {
    let stop = false
    let etag = ''
    void (async () => {
      while (!stop) {
        try {
          const r = await api<{ etag: string; alarms: Array<{ id: string }> }>(`/sos/live${etag ? `?etag=${etag}` : ''}`)
          if (stop) return
          etag = r.etag
          setAlarms(r.alarms)
          if (r.alarms.length) setRows((await api<{ sos: SosRow[] }>('/sos?days=2')).sos)
        } catch { await new Promise((res) => setTimeout(res, 10_000)) }
      }
    })()
    return () => { stop = true }
  }, [])
  const s = rows.find((x) => alarms.some((a) => a.id === x.id) && !hidden.includes(x.id))
  const blocked = useSiren(Boolean(s))
  if (!s) return null
  const ack = async () => {
    setBusy(true); setError(null)
    try { await post(`/sos/${s.id}/ack`, {}); setHidden((h) => [...h, s.id]) } catch (e) { setError(e) } finally { setBusy(false) }
  }
  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-black/60 p-4 backdrop-blur-sm sm:p-10">
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="bg-bad px-6 py-5 text-white">
          <div className="flex items-center gap-3 text-2xl font-extrabold"><Siren className="animate-pulse" size={32} /> SOS — {s.guardName}{s.level >= 1 ? <span className="rounded-lg bg-white/20 px-2 py-0.5 text-sm">escalated</span> : null}</div>
          <div className="mt-1 text-sm text-white/90">{s.siteName} · {hm(s.at)}{s.acc != null ? ` · ±${Math.round(s.acc)} m` : ' · location coming…'}{s.offline ? ' · sent late (no internet)' : ''}</div>
          {s.guardSafeAt ? <div className="mt-1 text-sm font-bold">Guard pressed “I am safe” at {hm(s.guardSafeAt)} — confirm by phone.</div> : null}
          {blocked ? <div className="mt-2 flex items-center gap-2 rounded-xl bg-white/20 px-3 py-2 text-xs font-bold"><Volume2 size={14} /> Click anywhere to hear the alarm sound</div> : null}
        </div>
        <div className="flex-1 space-y-3 overflow-auto p-5">
          {s.lat != null ? <MapView center={[s.lat, s.lng!]} height={260} pins={[{ lat: s.lat, lng: s.lng!, label: s.guardName ?? 'SOS', tone: 'bad', radius: s.acc ?? undefined }]} zoom={17} /> : null}
          <div className="text-sm"><b>Guard mobile:</b> {s.guardPhone ?? '—'}</div>
          <FormError error={error} />
        </div>
        <div className="flex flex-wrap gap-2 border-t border-line p-4">
          <Button disabled={busy} icon={Check} kind="danger" onClick={() => void ack()} size="lg">Acknowledge — I am handling it</Button>
          {s.guardPhone ? <Button icon={Phone} kind="ghost" onClick={() => { window.location.href = `tel:${s.guardPhone}` }} size="lg">Call guard</Button> : null}
          {s.lat != null ? <Button icon={MapPin} kind="ghost" onClick={() => window.open(`https://maps.google.com/?q=${s.lat},${s.lng}`, '_blank', 'noopener')} size="lg">Google Maps</Button> : null}
          <Button icon={X} kind="ghost" onClick={() => setHidden((h) => [...h, s.id])}>Hide (keeps ringing on phones)</Button>
        </div>
        <p className="pb-3 text-center text-[11px] text-slate-500">Not acknowledged in 2 min → agency admin alerted (then client if enabled).</p>
      </div>
    </div>
  )
}

/** Monitor → SOS: every SOS with its timeline (who, when, escalation, WhatsApp), resolve with a note. */
export function SosPage() {
  const [days, setDays] = useState(30)
  const list = useApi<{ sos: SosRow[] }>(`/sos?days=${days}`)
  const [openId, setOpenId] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const rows = list.data?.sos ?? []
  const s = rows.find((x) => x.id === openId)
  const act = async (path: 'ack' | 'resolve') => {
    if (!s) return
    setBusy(true); setError(null)
    try { await post(`/sos/${s.id}/${path}`, path === 'resolve' ? { note } : {}); setNote(''); await list.reload() } catch (e) { setError(e) } finally { setBusy(false) }
  }
  return (
    <>
      <PageHead actions={<select aria-label="Period" className="input !h-9" onChange={(e) => setDays(Number(e.target.value))} value={days}>{[7, 30, 90, 365].map((d) => <option key={d} value={d}>Last {d} days</option>)}</select>} sub="Every SOS with what happened and when: delivered, acknowledged, escalated, WhatsApp sent, resolved." title="SOS" />
      <div className="mb-3"><FormError error={list.error} /></div>
      {list.data && rows.length === 0 ? <EmptyState icon={Siren} text="Guards hold the red SOS button for 3 seconds. Supervisors' phones ring, then the agency admin after 2 minutes." title="No SOS in this period" /> : (
        <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
          <div className="card overflow-hidden">
            {rows.map((r) => (
              <button className={cx('flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left last:border-0 hover:bg-slate-50', openId === r.id && 'bg-amber-50')} key={r.id} onClick={() => setOpenId(r.id)} type="button">
                <Siren className={r.status === 'open' ? 'animate-pulse text-bad' : 'text-slate-400'} size={20} />
                <div className="min-w-0 flex-1"><div className="truncate text-sm font-bold">{r.guardName} · {r.siteName}</div><div className="text-xs text-slate-500">{when(r.at)}{r.ackAt ? ` · acknowledged in ${Math.max(1, Math.round((Date.parse(r.ackAt) - Date.parse(r.at)) / 1000))} s by ${r.ackByName}` : ''}</div></div>
                {r.level >= 1 ? <StatusBadge size="sm" tone="bad">Escalated</StatusBadge> : null}
                <StatusBadge size="sm" tone={STATUS[r.status][1]}>{STATUS[r.status][0]}</StatusBadge>
              </button>
            ))}
          </div>
          {s ? (
            <Card title={`SOS — ${s.guardName}`}>
              <div className="mb-3 text-xs text-slate-600">{s.siteName} · {when(s.at)}{s.acc != null ? ` · ±${Math.round(s.acc)} m` : ''}</div>
              {s.lat != null ? <div className="mb-3"><MapView center={[s.lat, s.lng!]} height={180} pins={[{ lat: s.lat, lng: s.lng!, label: 'SOS', tone: 'bad', radius: s.acc ?? undefined }]} zoom={17} /></div> : null}
              <ol className="mb-3 space-y-1 text-sm">
                {s.events.map((e, i) => <li className="flex gap-3" key={i}><span className="w-16 shrink-0 font-mono text-xs text-slate-500">{hm(e.at)}</span><span><b>{EVENT[e.kind] ?? e.kind}</b>{e.byName && e.kind !== 'raised' ? ` · ${e.byName}` : ''}{e.note ? ` — ${e.note}` : ''}</span></li>)}
              </ol>
              {s.status !== 'resolved' ? (
                <>
                  <textarea className="input mb-2 h-20 py-2" maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="What happened / what was done (needed to resolve)" value={note} />
                  <FormError error={error} />
                  <div className="mt-2 flex gap-2">
                    {s.status === 'open' ? <Button disabled={busy} icon={Check} kind="danger" onClick={() => void act('ack')}>Acknowledge</Button> : null}
                    <Button disabled={busy || note.trim().length < 3} kind="primary" onClick={() => void act('resolve')}>Resolve</Button>
                  </div>
                </>
              ) : <p className="text-sm"><b>Resolved by {s.resolvedByName}:</b> {s.resolvedNote}</p>}
            </Card>
          ) : null}
        </div>
      )}
    </>
  )
}

/** Monitor → Handovers: notes passed between shifts, with the duty numbers. */
export function HandoversPage() {
  const [siteId, setSiteId] = useState('')
  const sites = useApi<{ sites: Site[] }>('/sites')
  const list = useApi<{ handovers: HandoverRow[] }>(`/handovers?days=30${siteId ? `&siteId=${siteId}` : ''}`)
  const siteName = (id: string) => sites.data?.sites.find((x) => x.id === id)?.name ?? ''
  const rows = list.data?.handovers ?? []
  return (
    <>
      <PageHead actions={<select aria-label="Site" className="input !h-9" onChange={(e) => setSiteId(e.target.value)} value={siteId}><option value="">All sites</option>{(sites.data?.sites ?? []).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>} sub="What each guard passed on at the end of duty — last 30 days." title="Duty handovers" />
      <div className="mb-3"><FormError error={list.error} /></div>
      {list.data && rows.length === 0 ? <EmptyState icon={ClipboardList} text="Guards fill this in the app when they end duty: who takes over, notes, keys and register." title="No handovers yet" /> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-line text-left text-xs text-slate-500"><th className="px-4 py-2">When</th><th>Site</th><th>From → to</th><th>Rounds</th><th>Incidents</th><th className="w-[40%]">Notes</th><th>Read</th></tr></thead>
            <tbody>
              {rows.map((h) => (
                <tr className="border-b border-line align-top last:border-0" key={h.id}>
                  <td className="whitespace-nowrap px-4 py-2">{when(h.at)}</td>
                  <td className="py-2">{siteName(h.siteId)}</td>
                  <td className="py-2"><b>{h.fromName}</b> → {h.toName ?? <span className="text-slate-400">nobody named</span>}</td>
                  <td className="py-2">{h.stats ? `${h.stats.roundsDone}/${h.stats.roundsTotal}` : '—'}</td>
                  <td className="py-2">{h.stats?.incidents ?? '—'}</td>
                  <td className="py-2 pr-4">{h.notes ?? ''}{h.checklist.length ? <div className="mt-1 flex flex-wrap gap-1">{h.checklist.map((c) => <span className="rounded bg-ok-soft px-1.5 py-0.5 text-[11px] font-bold text-ok" key={c}>✓ {CHECK[c] ?? c}</span>)}</div> : null}</td>
                  <td className="py-2 pr-4 text-xs">{h.seenAt ? when(h.seenAt) : <span className="text-slate-400">not yet</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
