import { useCallback, useEffect, useRef, useState } from 'react'
import { App as CapApp } from '@capacitor/app'
import { AlarmClock, BatteryWarning, Check, ChevronRight, LogOut, MapPin, Phone, ShieldCheck, Siren, X } from 'lucide-react'
import { GuardDevice, type SosWatchStatus } from '@jgp/cap-guard'
import { Button, G, StatusBadge, cx } from '@jgp/ui'
import { NetworkError, api, post } from '../lib/api'
import { SupervisorQuickStart } from './QuickStart'
import { useApp } from '../lib/app'
import { Page, hhmm } from './parts'

type SosRow = {
  id: string; siteId: string; siteName: string; guardName: string | null; guardPhone: string | null; at: string; offline: boolean
  lat: number | null; lng: number | null; acc: number | null; status: 'open' | 'acknowledged' | 'resolved'; level: number
  ackByName: string | null; resolvedNote: string | null; guardSafeAt: string | null
  events: Array<{ kind: string; at: string; byName: string | null; note: string | null }>
}
const open = (url: string) => void GuardDevice.openUrl({ url }).catch(() => { window.location.href = url })
const ago = (iso: string) => { const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000)); return s < 90 ? `${s} s ago` : `${Math.round(s / 60)} min ago` }
const EVENT: Record<string, string> = {
  raised: 'SOS pressed', delivered: 'Alarm delivered', location: 'Location', guard_safe: 'Guard pressed "I am safe"', acknowledged: 'Acknowledged',
  escalated_admin: 'Escalated to agency admin', escalated_client: 'Client informed', whatsapp: 'WhatsApp', resolved: 'Resolved',
}
const TONE = { open: 'bad', acknowledged: 'warn', resolved: 'ok' } as const

/** Supervisor / admin on the phone: the SOS alarm (kit S1 slice + S2). English, like the web dashboard. */
export function SupervisorApp() {
  const { staff, logout, startWatch } = useApp()
  const [list, setList] = useState<SosRow[]>([])
  const [focus, setFocus] = useState<string | null>(null)
  const [watch, setWatch] = useState<SosWatchStatus | null>(null)
  const [active, setActive] = useState(true)
  const seen = useRef(new Set<string>())

  const load = useCallback(async () => { try { setList((await api<{ sos: SosRow[] }>('/sos?days=7')).sos) } catch { /* offline: keep */ } }, [])
  const checkWatch = useCallback(async () => setWatch(await GuardDevice.sosWatchStatus().catch(() => null)), [])

  useEffect(() => {
    void load(); void checkWatch()
    const subs = [CapApp.addListener('appStateChange', (s) => { setActive(s.isActive); if (s.isActive) { void load(); void checkWatch() } })]
    return () => { subs.forEach((p) => void p.then((h) => h.remove())) }
  }, [load, checkWatch])

  // While on screen: same long-poll as the alarm service, so the list and the SOS screen update at once.
  useEffect(() => {
    if (!active) return
    let stop = false
    let etag = ''
    void (async () => {
      while (!stop) {
        try {
          const r = await api<{ etag: string; alarms: Array<{ id: string }> }>(`/sos/live?wait=15${etag ? `&etag=${etag}` : ''}`)
          if (stop) return
          etag = r.etag
          await load()
          const fresh = r.alarms.find((a) => !seen.current.has(a.id))
          if (fresh) { seen.current.add(fresh.id); setFocus(fresh.id) }
        } catch (e) { await new Promise((res) => setTimeout(res, e instanceof NetworkError ? 5000 : 15000)) }
      }
    })()
    return () => { stop = true }
  }, [active, load])

  const current = list.find((s) => s.id === focus)
  if (current) return <SosAlarm onClose={() => setFocus(null)} onChange={load} s={current} />

  const openOnes = list.filter((s) => s.status !== 'resolved')
  return (
    <Page>
      <div className="bg-navy px-5 pb-5 pt-4 text-white">
        <div className="flex items-center gap-3">
          <ShieldCheck className="text-amber" size={26} />
          <div className="flex-1"><div className="text-lg font-extrabold">{staff?.role === 'agency_admin' ? 'Agency admin' : 'Supervisor'}</div><div className="text-xs text-white/70">{staff?.name}</div></div>
          <button aria-label="Log out" className="rounded-xl bg-white/10 p-2" onClick={() => void logout()} type="button"><LogOut size={18} /></button>
        </div>
      </div>
      <div className="-mt-3 flex-1 space-y-3 overflow-auto px-4 pb-6">
        <WatchCard onFix={async (kind) => { if (kind === 'start') await startWatch().catch(() => undefined); else if (kind === 'autostart') await GuardDevice.openAutostart(); else await GuardDevice.allowBackground({ fullScreen: kind === 'fullScreen' }); setTimeout(() => void checkWatch(), 800) }} w={watch} />
        <SupervisorQuickStart />
        <div className="label px-1">SOS · last 7 days</div>
        <div className={cx('overflow-hidden', G.card)}>
          {list.length === 0 ? <p className={cx('px-4 py-6 text-center text-sm', G.muted)}>No SOS. Your phone will ring when a guard presses SOS.</p> : null}
          {[...openOnes, ...list.filter((s) => s.status === 'resolved')].map((s) => (
            <button className="flex w-full items-center gap-3 border-b border-line px-3 py-3 text-left last:border-0 dark:border-white/10" key={s.id} onClick={() => setFocus(s.id)} type="button">
              <Siren className={s.status === 'open' ? 'animate-pulse text-bad' : 'text-slate-400'} size={22} />
              <div className="min-w-0 flex-1">
                <div className={cx('truncate text-sm font-bold', G.text)}>{s.guardName} · {s.siteName}</div>
                <div className={cx('text-[11px]', G.muted)}>{hhmm(s.at)} · {new Date(s.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}{s.ackByName ? ` · ${s.ackByName}` : ''}</div>
              </div>
              <StatusBadge size="sm" tone={TONE[s.status]}>{s.status === 'open' ? (s.level ? 'Escalated' : 'Open') : s.status === 'acknowledged' ? 'Handling' : 'Resolved'}</StatusBadge>
              <ChevronRight className="text-slate-400" size={16} />
            </button>
          ))}
        </div>
        <button className="flex w-full items-center gap-3 rounded-2xl border border-amber/50 bg-amber-50 px-4 py-3 text-left" onClick={() => open('https://guardpatrol.iotsoft.in/?utm_source=app&utm_medium=supervisor')} type="button">
          <div className="min-w-0 flex-1"><div className="text-sm font-extrabold text-navy">Know a new security agency?</div><div className="text-xs leading-snug text-slate-600">Run guards with face, GPS and QR proof — free for 3 months</div></div>
          <ChevronRight className="shrink-0 text-amber-700" size={20} />
        </button>
      </div>
    </Page>
  )
}

type Fix = 'start' | 'battery' | 'fullScreen' | 'autostart'
const AUTOSTART_DONE = 'jgp.autostartDone'

function WatchCard({ w, onFix }: { w: SosWatchStatus | null; onFix: (k: Fix) => Promise<void> }) {
  const [autoDone, setAutoDone] = useState(() => localStorage.getItem(AUTOSTART_DONE) === '1')
  if (!w) return null
  const problems: Array<[string, string, Fix | null]> = []
  if (!w.on) problems.push(['SOS alarm is off on this phone', 'Turn on', 'start'])
  if (w.on && !w.batteryFree) problems.push(['Phone may put the alarm to sleep', 'Allow', 'battery'])
  if (w.on && !w.fullScreen) problems.push(['Alarm cannot open over the lock screen', 'Allow', 'fullScreen'])
  if (w.on && !w.notifications) problems.push(['Notifications are off for this app (sound still rings)', '', null])
  const autostart = w.on && w.needsAutostart && !autoDone
  return (
    <div className={cx('p-4', G.card)}>
      <div className="flex items-center gap-3">
        <span className={cx('grid h-11 w-11 place-items-center rounded-2xl', problems.length || autostart ? 'bg-warn-soft' : 'bg-ok-soft')}>{problems.length || autostart ? <BatteryWarning className="text-warn" size={22} /> : <AlarmClock className="text-ok" size={22} />}</span>
        <div className="flex-1">
          <div className={cx('text-sm font-extrabold', G.text)}>{w.on && !problems.length && !autostart ? 'SOS alarm is on' : 'SOS alarm needs attention'}</div>
          <div className={cx('text-[11px]', G.muted)}>{w.on ? `Rings even when the app is closed or the phone is on silent${w.lastOkAt ? ` · server checked ${hhmm(new Date(w.lastOkAt).toISOString())}` : ''}` : 'Turn it on to hear SOS from your guards.'}</div>
        </div>
      </div>
      {problems.map(([text, btn, kind]) => (
        <div className="mt-2 flex items-center gap-2 rounded-xl bg-warn-soft px-3 py-2" key={text}>
          <span className="flex-1 text-xs font-semibold text-warn">{text}</span>
          {kind ? <Button kind="ghost" onClick={() => void onFix(kind)} size="sm">{btn}</Button> : null}
        </div>
      ))}
      {autostart ? (
        <div className="mt-2 rounded-xl bg-warn-soft px-3 py-2">
          <div className="text-xs font-semibold text-warn">{w.maker ? `${w.maker} phone: ` : ''}turn on <b>Autostart</b> for Guard Patrol, or the alarm stops when you close the app. Also set Battery saver to <b>No restrictions</b>.</div>
          <div className="mt-1.5 flex gap-2">
            <Button kind="ghost" onClick={() => void onFix('autostart')} size="sm">Open Autostart</Button>
            <Button kind="ghost" onClick={() => { localStorage.setItem(AUTOSTART_DONE, '1'); setAutoDone(true) }} size="sm">Done</Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

/** Kit S2: full screen, acknowledge, call the guard, map, resolve with a note. */
function SosAlarm({ s, onClose, onChange }: { s: SosRow; onClose: () => void; onChange: () => Promise<void> }) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const act = async (path: string, body: unknown) => {
    setBusy(true); setErr(null)
    try { await post(`/sos/${s.id}/${path}`, body); await onChange() } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  const map = s.lat != null ? `https://maps.google.com/?q=${s.lat},${s.lng}` : null
  return (
    <div className="flex min-h-screen flex-col bg-page dark:bg-navy-900">
      <div className={cx('px-5 pb-4 pt-6 text-white', s.status === 'open' ? 'bg-bad' : s.status === 'acknowledged' ? 'bg-warn' : 'bg-slate-600')}>
        <div className="flex items-start gap-2">
          <Siren className={cx(s.status === 'open' && 'animate-pulse')} size={28} />
          <div className="flex-1">
            <div className="text-xl font-extrabold">SOS — {s.guardName}</div>
            <div className="text-xs text-white/85">{s.siteName} · {hhmm(s.at)} · {ago(s.at)}{s.acc != null ? ` · ±${Math.round(s.acc)} m` : ' · location coming…'}{s.offline ? ' · sent late (no internet)' : ''}</div>
            {s.guardSafeAt ? <div className="mt-1 text-xs font-bold">Guard pressed “I am safe” at {hhmm(s.guardSafeAt)} — confirm by phone.</div> : null}
          </div>
          <button aria-label="Close" className="rounded-xl bg-white/15 p-2" onClick={onClose} type="button"><X size={18} /></button>
        </div>
      </div>
      <div className="flex-1 space-y-3 overflow-auto p-4">
        <div className="grid grid-cols-2 gap-2">
          <Button disabled={!s.guardPhone} full icon={Phone} kind="ghost" onClick={() => open(`tel:${s.guardPhone}`)} size="lg">Call guard</Button>
          <Button disabled={!map} full icon={MapPin} kind="ghost" onClick={() => map && open(map)} size="lg">Open map</Button>
        </div>
        <div className={cx('p-3', G.card)}>
          {s.events.map((e, i) => (
            <div className="flex gap-3 py-1 text-xs" key={i}>
              <span className="w-11 shrink-0 font-mono text-slate-500">{hhmm(e.at)}</span>
              <span className={cx('flex-1', G.text)}><b>{EVENT[e.kind] ?? e.kind}</b>{e.byName && e.kind !== 'raised' ? ` · ${e.byName}` : ''}{e.note ? ` — ${e.note}` : ''}</span>
            </div>
          ))}
        </div>
        {s.status !== 'resolved' ? (
          <textarea className="h-20 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-navy dark:border-white/10 dark:bg-navy-700 dark:text-white" maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="What happened / what was done (needed to resolve)" value={note} />
        ) : <p className={cx('text-sm', G.text)}><b>Resolved:</b> {s.resolvedNote}</p>}
        {err ? <p className="text-sm font-semibold text-bad">{err}</p> : null}
      </div>
      <div className="space-y-2 p-4">
        {s.status === 'open' ? <Button disabled={busy} full icon={Check} kind="danger" onClick={() => void act('ack', note.trim() ? { note: note.trim() } : {})} size="xl">Acknowledge — I am handling it</Button> : null}
        {s.status !== 'resolved' ? <Button disabled={busy || note.trim().length < 3} full kind={s.status === 'open' ? 'ghost' : 'primary'} onClick={() => void act('resolve', { note: note.trim() })} size="lg">Resolve with note</Button> : null}
        {s.status === 'open' ? <p className="text-center text-[11px] text-slate-500">Not acknowledged in 2 min → agency admin is alerted (then client if enabled).</p> : null}
      </div>
    </div>
  )
}
