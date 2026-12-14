import { useState } from 'react'
import { AlarmClock, CalendarCheck, Hand, LogIn, LogOut, ScanFace, Smartphone, WifiOff } from 'lucide-react'
import { localDate } from '@jgp/shared'
import { Avatar, Button, Card, DataTable, EmptyState, Field, PageHead, StatusBadge } from '@jgp/ui'
import { post } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/useApi'
import { FormError } from './FormError'
import type { Duty, Punch, Site } from './types'
import { AttendanceMonth } from './AttendanceMonth'
import { cx } from '@jgp/ui'

const time = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' })
const hm = (min: number | null) => (min == null ? '—' : `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')} h`)
const FLAG: Record<string, string> = { OUTSIDE_SITE: 'Outside site', GPS_WEAK: 'Weak GPS', GPS_MOCK: 'Fake GPS', FACE_NO_MATCH: 'Face low', OUT_OUTSIDE_SITE: 'Left site' }
const REASON: Record<string, string> = { injury: 'Injury / bandage', poor_light: 'Poor light', camera_fault: 'Phone camera fault', phone_lost: 'Phone lost / broken', other: 'Other' }
type RosterGuard = { id: string; name: string; empId: string | null; phone: string | null; siteIds: string[]; duty: Duty | null }

function PunchCell({ p }: { p: Punch | null }) {
  if (!p) return <span className="text-xs text-slate-400">—</span>
  return (
    <span className="flex max-w-[190px] flex-col gap-0.5 text-xs">
      <b className="tabular-nums text-navy">{time(p.at)}</b>
      <span className="flex flex-wrap items-center gap-1">
        {p.method === 'face' ? <StatusBadge size="sm" tone="ok">Face {p.faceScore}%</StatusBadge> : <StatusBadge size="sm" tone="review">Manual</StatusBadge>}
        {p.offline ? <StatusBadge size="sm" tone="idle">Offline</StatusBadge> : null}
        {p.flags.map((f) => <StatusBadge key={f} size="sm" tone="warn">{FLAG[f] ?? f}</StatusBadge>)}
      </span>
      {p.distanceM != null ? <span className="text-slate-500">{p.distanceM} m from centre · ±{p.acc} m</span> : p.manualReason ? <span className="text-slate-500">by {p.manualByName} · {REASON[p.manualReason]}</span> : null}
    </span>
  )
}

/** Day view of duties (face + GPS verified or manual). Monthly grid, rules and payroll Excel come with shifts. */
export function AttendancePage() {
  const { me } = useAuth()
  const [date, setDate] = useState(localDate(new Date()))
  const [view, setView] = useState<'day' | 'month'>('day')
  const [siteId, setSiteId] = useState('')
  const q = `/attendance?date=${date}${siteId ? `&siteId=${siteId}` : ''}`
  const day = useApi<{ duties: Duty[] }>(q)
  const roster = useApi<{ guards: RosterGuard[] }>('/attendance/roster')
  const sites = useApi<{ sites: Site[] }>('/sites')
  const siteName = (id: string) => sites.data?.sites.find((s) => s.id === id)?.name ?? '—'
  const [manual, setManual] = useState<{ g: RosterGuard; kind: 'in' | 'out' } | null>(null)
  const canManual = me?.role === 'agency_admin' || me?.role === 'supervisor'
  const duties = day.data?.duties ?? []
  const onDuty = (roster.data?.guards ?? []).filter((g) => g.duty)
  const offDuty = (roster.data?.guards ?? []).filter((g) => !g.duty && (!siteId || g.siteIds.includes(siteId)))
  const refresh = async () => { await Promise.all([day.reload(), roster.reload()]) }
  const [waking, setWaking] = useState<string | null>(null)
  const [wakeErr, setWakeErr] = useState<unknown>(null)
  const wake = async (dutyId: string) => {
    setWaking(dutyId); setWakeErr(null)
    try { await post(`/attendance/${dutyId}/wake`, {}); await roster.reload() } catch (e) { setWakeErr(e) } finally { setWaking(null) }
  }
  /** Guard phone status from the duty watch: seen recently / switched off / unreachable. */
  const phoneLine = (d: Duty) => {
    if (!d.phone) return null
    const ago = Math.round((Date.now() - Date.parse(d.phone.seenAt)) / 60_000)
    if (d.phone.offAt) return <span className="flex items-center gap-1 text-bad"><Smartphone size={11} /> phone switched off {time(d.phone.offAt)}</span>
    if (ago >= 10) return <span className="flex items-center gap-1 text-bad"><Smartphone size={11} /> phone not reachable for {ago} min</span>
    return <span className="flex items-center gap-1 text-ok"><Smartphone size={11} /> phone online</span>
  }

  return (
    <>
      <PageHead
        actions={<div className="flex gap-2">
          <div className="flex rounded-xl bg-slate-100 p-0.5">{(['day', 'month'] as const).map((v) => <button className={cx('h-8 rounded-lg px-3 text-xs font-bold', view === v ? 'bg-white text-navy shadow-sm' : 'text-slate-500')} key={v} onClick={() => setView(v)} type="button">{v === 'day' ? 'Day' : 'Month'}</button>)}</div>
          {view === 'day' ? <input aria-label="Date" className="input !h-9" onChange={(e) => setDate(e.target.value)} type="date" value={date} /> : null}<select aria-label="Site" className="input !h-9" onChange={(e) => setSiteId(e.target.value)} value={siteId}><option value="">All sites</option>{(sites.data?.sites ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>}
        sub={`${onDuty.length} on duty now · face + GPS verified`}
        title="Attendance"
      />
      {view === 'month' ? <AttendanceMonth siteId={siteId} sites={sites.data?.sites ?? []} /> : <>
      {manual ? <ManualForm g={manual.g} kind={manual.kind} onClose={() => setManual(null)} onSaved={async () => { setManual(null); await refresh() }} /> : null}
      <div className="mb-3"><FormError error={day.error ?? roster.error} /></div>
      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card pad={false} title={`Duties · ${new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`}>
          {duties.length === 0 ? <EmptyState icon={CalendarCheck} text="Duties appear here when guards check in on the phone app." title="No duties on this day" /> : (
            <DataTable
              cols={[{ key: 'g', label: 'Guard' }, { key: 's', label: 'Site' }, { key: 'i', label: 'Check-in' }, { key: 'o', label: 'Check-out' }, { key: 'w', label: 'Worked', align: 'right' }]}
              rows={duties.map((d) => ({
                g: <span className="flex items-center gap-2"><Avatar name={d.guardName ?? '?'} size={28} /><b className="text-sm">{d.guardName}</b></span>,
                s: <span className="text-xs">{siteName(d.siteId)}</span>,
                i: <PunchCell p={d.in} />,
                o: d.status === 'on_duty' ? <StatusBadge size="sm" tone="ok">On duty</StatusBadge> : <PunchCell p={d.out} />,
                w: <span className="whitespace-nowrap text-xs tabular-nums">{hm(d.workedMin)}</span>,
              }))}
            />
          )}
        </Card>
        <Card title="Right now">
          {(roster.data?.guards ?? []).length === 0 ? <p className="text-sm text-slate-500">No guards on your sites yet.</p> : (
            <div className="divide-y divide-line">
              {[...onDuty, ...offDuty].map((g) => (
                <div className="flex items-center gap-3 py-2.5" key={g.id}>
                  <Avatar name={g.name} size={30} />
                  <div className="flex-1 text-sm"><b>{g.name}</b><div className="text-xs text-slate-500">{g.duty ? `On duty since ${time(g.duty.in!.at)} · ${siteName(g.duty.siteId)}` : g.siteIds.length ? `Off duty · ${siteName(g.siteIds[0]!)}` : 'No site assigned'}</div>{g.duty ? <div className="text-[11px]">{phoneLine(g.duty)}{g.duty.wakeRequestAt && (!g.duty.awakeAt || g.duty.awakeAt < g.duty.wakeRequestAt) ? <span className="text-warn"> · alarm ringing since {time(g.duty.wakeRequestAt)}</span> : null}</div> : null}</div>
                  {g.duty ? <StatusBadge size="sm" tone="ok">On duty</StatusBadge> : <StatusBadge size="sm" tone="idle">Off</StatusBadge>}
                  {canManual && g.duty ? <Button disabled={waking === g.duty.id} icon={AlarmClock} kind="ghost" onClick={() => void wake(g.duty!.id)} size="sm">Wake</Button> : null}
                  {canManual && (g.duty || g.siteIds.length) ? <Button icon={g.duty ? LogOut : LogIn} kind="ghost" onClick={() => setManual({ g, kind: g.duty ? 'out' : 'in' })} size="sm">Manual</Button> : null}
                </div>
              ))}
            </div>
          )}
          <FormError error={wakeErr} />
          <p className="mt-3 flex items-start gap-2 text-[11px] text-slate-500"><AlarmClock className="mt-0.5 shrink-0" size={13} /> Wake rings the guard's phone at full volume, even on silent, until the guard taps “I'm awake” or scans a checkpoint. It also rings by itself when a round is pending (Settings).</p>
          <p className="mt-1 flex items-start gap-2 text-[11px] text-slate-500"><ScanFace className="mt-0.5 shrink-0" size={13} /> Guards check in on their own phone with face + GPS. Use Manual only when the face check cannot work; it is recorded with your name and never counts as face-verified.</p>
          <p className="mt-1 flex items-start gap-2 text-[11px] text-slate-500"><WifiOff className="mt-0.5 shrink-0" size={13} /> Offline check-ins arrive when the phone reconnects and are marked Offline.</p>
        </Card>
      </div>
      </>}
    </>
  )
}

function ManualForm({ g, kind, onClose, onSaved }: { g: RosterGuard; kind: 'in' | 'out'; onClose: () => void; onSaved: () => Promise<void> }) {
  const [reason, setReason] = useState('injury')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const save = async () => {
    setBusy(true); setError(null)
    try { await post('/attendance/manual', { guardId: g.id, kind, reason, ...(note ? { note } : {}) }); await onSaved() } catch (e) { setError(e) } finally { setBusy(false) }
  }
  return (
    <Card className="mb-3" title={`Manual ${kind === 'in' ? 'check-in' : 'check-out'} · ${g.name}`}>
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="Reason"><select className="input" onChange={(e) => setReason(e.target.value)} value={reason}>{Object.entries(REASON).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field hint={reason === 'other' ? 'Required' : 'Optional'} label="Note"><input className="input" maxLength={300} onChange={(e) => setNote(e.target.value)} value={note} /></Field>
      </div>
      <p className="mt-2 flex items-center gap-2 text-[11px] text-slate-500"><Hand size={13} /> Recorded as "Manual — supervisor" with your name, reason and time. It never counts as face-verified.</p>
      <div className="mt-2"><FormError error={error} /></div>
      <div className="mt-3 flex gap-2"><Button disabled={busy} onClick={() => void save()}>{kind === 'in' ? 'Check in' : 'Check out'}</Button><Button kind="ghost" onClick={onClose}>Cancel</Button></div>
    </Card>
  )
}
