import { useEffect, useState } from 'react'
import { Check, FileSpreadsheet, FileText, PencilLine, X } from 'lucide-react'
import { DAY_MARK, DEFAULT_RULES, hhmmOf, hours2dp, localDate, type AttendanceRules, type DayResult } from '@jgp/shared'
import { Avatar, Button, Card, EmptyState, Field, StatusBadge, cx } from '@jgp/ui'
import { download, patch, post } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/useApi'
import { FormError } from './FormError'
import type { CorrectionRow, Duty, GridRow, MonthGrid, Site, TenantInfo } from './types'

const TONE: Record<string, string> = { ok: 'bg-ok-soft text-ok', warn: 'bg-warn-soft text-warn', bad: 'bg-bad-soft text-bad', idle: 'bg-slate-100 text-slate-400', info: 'bg-info-soft text-info' }
const time = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' }) : '—')
const dayLabel = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', weekday: 'short' })
const what = (c: CorrectionRow) => (c.kind === 'leave' ? 'Mark as leave' : [c.inTime ? `in ${c.inTime}` : null, c.outTime ? `out ${c.outTime}` : null].filter(Boolean).join(' · '))

/** Kit A6 · monthly grid + payroll export + corrections + rules. */
export function AttendanceMonth({ siteId, sites }: { siteId: string; sites: Site[] }) {
  const { me } = useAuth()
  const isAdmin = me?.role === 'agency_admin'
  const [month, setMonth] = useState(localDate(new Date()).slice(0, 7))
  const q = `month=${month}${siteId ? `&siteId=${siteId}` : ''}`
  const grid = useApi<MonthGrid>(`/attendance/month?${q}`)
  const corr = useApi<{ corrections: CorrectionRow[] }>('/corrections?status=pending')
  const [cell, setCell] = useState<{ row: GridRow; date: string } | null>(null)
  const [error, setError] = useState<unknown>(null)
  const rows = grid.data?.rows ?? []
  const dates = grid.data?.dates ?? []
  const siteLabel = siteId ? sites.find((s) => s.id === siteId)?.name ?? '' : 'All sites'
  const monthLabel = new Date(`${month}-15T12:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
  const refresh = async () => { await Promise.all([grid.reload(), corr.reload()]) }
  const get = async (fmt: 'xlsx' | 'txt') => {
    setError(null)
    try {
      if (fmt === 'xlsx') await download(`/attendance/export.xlsx?${q}`, `guard-attendance-${month}.xlsx`)
      else await download(`/attendance/export-edgefolio.txt?${q}`, `AGL_guardpatrol_${month}.txt`)
    } catch (e) { setError(e) }
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input aria-label="Month" className="input !h-9 !w-auto" onChange={(e) => e.target.value && setMonth(e.target.value)} type="month" value={month} />
        <span className="text-xs text-slate-500">{monthLabel} · {siteLabel} · face + GPS verified</span>
        <span className="flex-1" />
        <Button icon={FileSpreadsheet} kind="ghost" onClick={() => void get('xlsx')} size="sm">Excel for payroll</Button>
        <Button icon={FileText} kind="ghost" onClick={() => void get('txt')} size="sm">EdgeFolio file</Button>
      </div>
      <div className="mb-3"><FormError error={error ?? grid.error} /></div>
      {cell ? <DayPanel cell={cell} key={`${cell.row.guard.id}${cell.date}`} onClose={() => setCell(null)} onSaved={refresh} /> : null}
      <Card pad={false}>
        {grid.loading && !grid.data ? <div className="p-6 text-sm text-slate-500">Loading…</div> : rows.length === 0 ? <EmptyState icon={FileSpreadsheet} text="Guards of this site appear here." title="No guards" /> : (
          <div className="overflow-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-line">
                  <th className="label sticky left-0 bg-white px-4 py-2 text-left">Guard</th>
                  {dates.map((d) => <th className={cx('label w-9 px-0.5 text-center', d === grid.data?.today && 'text-navy')} key={d}>{Number(d.slice(8))}</th>)}
                  <th className="label px-3 text-right">Present</th><th className="label px-3 text-right">Late</th><th className="label px-4 text-right">OT h</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr className="border-b border-line last:border-0" key={r.guard.id}>
                    <td className="sticky left-0 whitespace-nowrap bg-white px-4 py-2"><b className="block font-semibold text-navy">{r.guard.name}</b><span className="text-[10px] text-slate-400">{[r.guard.empId, r.shift.name].filter(Boolean).join(' · ')}</span></td>
                    {r.days.map((d, i) => (
                      <td className="px-0.5 py-1.5 text-center" key={dates[i]}>
                        {d ? (
                          <button className={cx('inline-grid h-7 w-8 place-items-center rounded-md font-bold hover:ring-2 hover:ring-navy/30', TONE[DAY_MARK[d.status].tone])} onClick={() => setCell({ row: r, date: d.date })} title={`${dayLabel(d.date)} · ${DAY_MARK[d.status].label}${d.inAt ? ` · ${time(d.inAt)}–${time(d.outAt)}` : ''}`} type="button">
                            {DAY_MARK[d.status].mark}
                          </button>
                        ) : <span className="inline-block h-7 w-8" />}
                      </td>
                    ))}
                    <td className="px-3 text-right font-bold tabular-nums">{r.summary.present}{r.summary.halfDays ? <span className="font-normal text-warn"> +{r.summary.halfDays}½</span> : null}</td>
                    <td className="px-3 text-right tabular-nums text-warn">{r.summary.late || ''}</td>
                    <td className="px-4 text-right tabular-nums">{r.summary.otMin ? hours2dp(r.summary.otMin) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-wrap gap-3 border-t border-line px-4 py-2.5 text-[11px] text-slate-500">
          {Object.values(DAY_MARK).map((m) => <span className="flex items-center gap-1.5" key={m.mark}><span className={cx('rounded px-1.5 font-bold', TONE[m.tone])}>{m.mark}</span>{m.label}</span>)}
          <span className="ml-auto">Click a day to see it or correct it · EdgeFolio file: Attendance → Import → ALOG</span>
        </div>
      </Card>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Corrections list={corr.data?.corrections ?? []} meId={me?.id} isAdmin={isAdmin} onDone={refresh} />
        <Rules editable={isAdmin} />
      </div>
    </>
  )
}

function Corrections({ list, meId, isAdmin, onDone }: { list: CorrectionRow[]; meId?: string; isAdmin: boolean; onDone: () => Promise<void> }) {
  const [error, setError] = useState<unknown>(null)
  const decide = async (c: CorrectionRow, decision: 'approve' | 'reject') => {
    setError(null)
    try { await post(`/corrections/${c.id}/decide`, { decision }); await onDone() } catch (e) { setError(e) }
  }
  void meId
  return (
    <Card title={`Correction requests${list.length ? ` · ${list.length}` : ''}`}>
      <FormError error={error} />
      {list.length === 0 ? <p className="text-sm text-slate-500">Nothing waiting. Guards can ask from the app (History), supervisors from a grid day.</p> : list.map((c) => (
        <div className="flex items-center gap-3 border-b border-line py-2.5 last:border-0" key={c.id}>
          <Avatar name={c.guardName ?? '?'} size={30} />
          <div className="flex-1 text-sm">
            <b>{c.guardName}</b> <span className="text-xs text-slate-500">· {dayLabel(c.date)} · {what(c)}</span>
            <div className="text-xs text-slate-500">“{c.reason}” — {c.requestedRole === 'guard' ? 'asked by the guard' : `by ${c.requestedByName}`}</div>
          </div>
          <Button icon={X} kind="ghost" onClick={() => void decide(c, 'reject')} size="sm">Reject</Button>
          <Button icon={Check} kind="primary" onClick={() => void decide(c, 'approve')} size="sm">Approve</Button>
        </div>
      ))}
      {!isAdmin ? <p className="mt-2 text-[11px] text-slate-500">Your own requests go to the admin or another supervisor.</p> : null}
    </Card>
  )
}

function Rules({ editable }: { editable: boolean }) {
  const t = useApi<{ tenant: TenantInfo }>(editable ? '/tenant' : null)
  const [r, setR] = useState<AttendanceRules>(DEFAULT_RULES)
  const [msg, setMsg] = useState<string | null>(null)
  const [error, setError] = useState<unknown>(null)
  useEffect(() => { if (t.data) setR({ ...DEFAULT_RULES, ...(t.data.tenant.settings.attendance ?? {}) }) }, [t.data])
  const hm = (min: number) => hhmmOf(min)
  const fromHm = (v: string) => { const [h, m] = v.split(':').map(Number); return (h || 0) * 60 + (m || 0) }
  const save = async () => {
    setError(null); setMsg(null)
    try { await patch('/tenant', { settings: { attendance: r } }); setMsg('Saved. The grid uses the new rules.') } catch (e) { setError(e) }
  }
  return (
    <Card title="Rules">
      <div className="grid grid-cols-2 gap-3">
        <Field hint="Grace after shift start" label="Late after (min)"><input className="input" disabled={!editable} max={240} min={0} onChange={(e) => setR({ ...r, lateAfterMin: Number(e.target.value) || 0 })} type="number" value={r.lateAfterMin} /></Field>
        <Field hint="Grace before shift end" label="Early leave before (min)"><input className="input" disabled={!editable} max={240} min={0} onChange={(e) => setR({ ...r, earlyBeforeMin: Number(e.target.value) || 0 })} type="number" value={r.earlyBeforeMin} /></Field>
        <Field hint="Worked hours, h:mm" label="Overtime after"><input className="input" disabled={!editable} defaultValue={hm(r.otAfterMin)} key={`ot${r.otAfterMin}`} onBlur={(e) => setR({ ...r, otAfterMin: Math.max(60, fromHm(e.target.value)) })} /></Field>
        <Field hint="0:00 = no half days" label="Half day below"><input className="input" disabled={!editable} defaultValue={hm(r.halfDayBelowMin)} key={`hd${r.halfDayBelowMin}`} onBlur={(e) => setR({ ...r, halfDayBelowMin: fromHm(e.target.value) })} /></Field>
      </div>
      <p className="mt-2 text-[11px] text-slate-500">Weekly off comes from each guard's shift (Set up → Shifts).</p>
      <div className="mt-2"><FormError error={error ?? t.error} /></div>
      {msg ? <p className="mt-2 text-xs font-semibold text-ok">{msg}</p> : null}
      {editable ? <div className="mt-3"><Button onClick={() => void save()} size="sm">Save rules</Button></div> : <p className="mt-2 text-xs text-slate-500">Only the agency admin can change the rules.</p>}
    </Card>
  )
}

/** One guard-day: what happened, and a correction (admin: applies at once; supervisor: request). */
function DayPanel({ cell, onClose, onSaved }: { cell: { row: GridRow; date: string }; onClose: () => void; onSaved: () => Promise<void> }) {
  const { me } = useAuth()
  const detail = useApi<{ duties: Array<Duty & { correctedFrom: { inAt?: string; outAt?: string } | null }>; leave: boolean; corrections: CorrectionRow[] }>(`/attendance/guard-day?guardId=${cell.row.guard.id}&date=${cell.date}`)
  const day = cell.row.days.find((d) => d?.date === cell.date) as DayResult | undefined
  const [kind, setKind] = useState<'times' | 'leave'>('times')
  const [inTime, setIn] = useState('')
  const [outTime, setOut] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  const [error, setError] = useState<unknown>(null)
  useEffect(() => { if (day?.inAt) setIn(time(day.inAt)); if (day?.outAt) setOut(time(day.outAt)) }, [day?.inAt, day?.outAt])
  const save = async () => {
    setBusy(true); setError(null)
    try {
      const r = await post<{ correction: CorrectionRow }>('/corrections', { guardId: cell.row.guard.id, date: cell.date, kind, reason, ...(kind === 'times' ? { ...(inTime ? { inTime } : {}), ...(outTime ? { outTime } : {}) } : {}) })
      setDone(r.correction.status === 'approved' ? 'Saved and applied.' : 'Sent for approval.')
      await Promise.all([onSaved(), detail.reload()])
    } catch (e) { setError(e) } finally { setBusy(false) }
  }
  return (
    <Card action={<Button icon={X} kind="ghost" onClick={onClose} size="sm" />} className="mb-3" title={`${cell.row.guard.name} · ${dayLabel(cell.date)}`}>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="text-sm">
          {day ? (
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone={DAY_MARK[day.status].tone === 'idle' ? 'idle' : DAY_MARK[day.status].tone === 'info' ? 'info' : DAY_MARK[day.status].tone}>{DAY_MARK[day.status].label}</StatusBadge>
              {day.netMin ? <span className="text-xs text-slate-600">Worked {hhmmOf(day.netMin)} h{day.breakMin ? ` (break ${day.breakMin} min off)` : ''}</span> : null}
              {day.lateMin ? <span className="text-xs text-warn">Late {day.lateMin} min</span> : null}
              {day.earlyMin ? <span className="text-xs text-warn">Left {day.earlyMin} min early</span> : null}
              {day.otMin ? <span className="text-xs text-info">OT {hhmmOf(day.otMin)} h</span> : null}
            </div>
          ) : null}
          <div className="mt-2 space-y-1.5">
            {(detail.data?.duties ?? []).map((d) => (
              <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs" key={d.id}>
                <b className="tabular-nums">{time(d.in?.at)} – {d.out ? time(d.out.at) : 'on duty'}</b>
                <span className="ml-2 text-slate-500">{d.in?.method === 'face' ? `Face ${d.in.faceScore}%` : `Manual · ${d.in?.manualByName ?? ''}`}{d.in?.offline ? ' · offline' : ''}</span>
                {d.correctedFrom ? <div className="mt-0.5 text-[11px] text-slate-500">Corrected — was {time(d.correctedFrom.inAt)} – {d.correctedFrom.outAt ? time(d.correctedFrom.outAt) : 'no check-out'}</div> : null}
              </div>
            ))}
            {detail.data && !detail.data.duties.length ? <p className="text-xs text-slate-500">No duty recorded{detail.data.leave ? ' · marked as leave' : ''}.</p> : null}
            {(detail.data?.corrections ?? []).map((c) => <div className="text-[11px] text-slate-500" key={c.id}>Request: {what(c)} — “{c.reason}” · <b>{c.status}</b>{c.decidedByName ? ` by ${c.decidedByName}` : ''}</div>)}
          </div>
        </div>
        <div>
          <div className="mb-2 flex gap-1.5">
            <button className={cx('h-8 rounded-lg px-3 text-xs font-bold', kind === 'times' ? 'bg-navy text-white' : 'bg-slate-100 text-slate-600')} onClick={() => setKind('times')} type="button">Set times</button>
            <button className={cx('h-8 rounded-lg px-3 text-xs font-bold', kind === 'leave' ? 'bg-navy text-white' : 'bg-slate-100 text-slate-600')} onClick={() => setKind('leave')} type="button">Mark leave</button>
          </div>
          {kind === 'times' ? (
            <div className="grid grid-cols-2 gap-2">
              <Field label="Check-in"><input className="input" onChange={(e) => setIn(e.target.value)} type="time" value={inTime} /></Field>
              <Field hint="Earlier than check-in = next day" label="Check-out"><input className="input" onChange={(e) => setOut(e.target.value)} type="time" value={outTime} /></Field>
            </div>
          ) : null}
          <Field label="Reason"><input className="input" maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="e.g. phone battery died, was on duty" value={reason} /></Field>
          <div className="mt-2"><FormError error={error} /></div>
          {done ? <p className="mt-1 text-xs font-semibold text-ok">{done}</p> : null}
          <div className="mt-2 flex items-center gap-2">
            <Button disabled={busy || reason.trim().length < 3 || (kind === 'times' && !inTime && !outTime)} icon={PencilLine} onClick={() => void save()} size="sm">{me?.role === 'agency_admin' ? 'Save correction' : 'Send for approval'}</Button>
            <span className="text-[11px] text-slate-500">Recorded as manual with your name; never counts as face-verified.</span>
          </div>
        </div>
      </div>
    </Card>
  )
}
