import { useState } from 'react'
import { AlertTriangle, Bell, Check, QrCode, ShieldAlert, X } from 'lucide-react'
import { PATROL_STATUS, REASON, localDate } from '@jgp/shared'
import { Button, Card, DataTable, EmptyState, PageHead, ProgressRing, StatusBadge, cx } from '@jgp/ui'
import { post } from '../lib/api'
import { useApi } from '../lib/useApi'
import { FormError } from './FormError'
import type { AlertRow, RoundRow, ScanRow, Site } from './types'

const hm = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' })
const RESULT: Record<ScanRow['result'], { label: string; tone: 'ok' | 'review' | 'bad' }> = { verified: { label: 'Verified', tone: 'ok' }, review: { label: 'Needs review', tone: 'review' }, refused: { label: 'Refused', tone: 'bad' } }

/** Monitor · rounds of a shift date, alerts (missed / partial / wrong QR) and scans to review. */
export function PatrolsPage() {
  const [date, setDate] = useState(localDate(new Date()))
  const [siteId, setSiteId] = useState('')
  const sites = useApi<{ sites: Site[] }>('/sites')
  const rounds = useApi<{ rounds: RoundRow[] }>(`/rounds?date=${date}${siteId ? `&siteId=${siteId}` : ''}`)
  const alerts = useApi<{ alerts: AlertRow[] }>('/alerts')
  const review = useApi<{ scans: ScanRow[] }>(`/rounds/scans?result=review${siteId ? `&siteId=${siteId}` : ''}`)
  const [open, setOpen] = useState<string | null>(null)
  const [error, setError] = useState<unknown>(null)
  const list = rounds.data?.rounds ?? []
  const siteName = (id: string | null) => sites.data?.sites.find((s) => s.id === id)?.name ?? ''
  const scheduled = list.reduce((n, r) => n + r.total, 0)
  const verified = list.reduce((n, r) => n + r.done, 0)
  const ended = list.filter((r) => ['completed', 'late', 'partial', 'missed'].includes(r.status))
  const ack = async (a: AlertRow) => { setError(null); try { await post(`/alerts/${a.id}/ack`, {}); await alerts.reload() } catch (e) { setError(e) } }
  const pct = scheduled ? Math.round((verified / scheduled) * 100) : 0

  return (
    <>
      <PageHead
        actions={<div className="flex gap-2"><input aria-label="Date" className="input !h-9" onChange={(e) => e.target.value && setDate(e.target.value)} type="date" value={date} /><select aria-label="Site" className="input !h-9" onChange={(e) => setSiteId(e.target.value)} value={siteId}><option value="">All sites</option>{(sites.data?.sites ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>}
        sub="Night rounds belong to the date the shift starts"
        title="Patrols"
      />
      <div className="mb-3"><FormError error={error ?? rounds.error ?? alerts.error} /></div>
      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          <Card>
            <div className="flex flex-wrap items-center gap-6">
              <ProgressRing label={`${pct}%`} tone={pct >= 90 ? 'ok' : pct >= 75 ? 'warn' : 'bad'} value={pct} />
              <div className="text-sm"><b className="text-navy">{verified} of {scheduled}</b> checkpoint scans verified<div className="text-xs text-slate-500">Compliance = verified scans ÷ scheduled scans</div></div>
              {(['completed', 'late', 'partial', 'missed'] as const).map((s) => <div className="text-center" key={s}><div className="text-xl font-extrabold tabular-nums">{list.filter((r) => r.status === s).length}</div><StatusBadge size="sm" tone={PATROL_STATUS[s].tone}>{PATROL_STATUS[s].label}</StatusBadge></div>)}
              <span className="text-xs text-slate-500">{list.length - ended.length} still to come / running</span>
            </div>
          </Card>
          <Card pad={false} title="Rounds">
            {list.length === 0 ? <EmptyState icon={QrCode} text="Rounds appear once a route with a schedule exists for the site (Set up → Routes)." title="No rounds on this date" /> : (
              <DataTable
                cols={[{ key: 't', label: 'Time', w: '80px' }, { key: 'r', label: 'Route' }, { key: 'p', label: 'Checkpoints' }, { key: 's', label: 'Status' }, { key: 'f', label: 'Signals' }]}
                rows={list.map((r) => ({
                  t: <button className="text-left text-sm font-bold tabular-nums text-navy underline-offset-2 hover:underline" onClick={() => setOpen(open === r.id ? null : r.id)} type="button">{hm(r.dueAt)}{r.random ? <span className="block text-[10px] font-semibold text-amber-700">random</span> : null}</button>,
                  r: <span className="text-sm"><b>{r.routeName}</b>{!siteId ? <span className="block text-xs text-slate-500">{siteName(r.siteId)}</span> : null}</span>,
                  p: (
                    <span className="flex flex-wrap gap-1">
                      {r.stops.map((s) => <span className={cx('rounded px-1.5 py-0.5 font-mono text-[10px] font-bold', s.done ? 'bg-ok-soft text-ok' : s.mandatory ? (['partial', 'missed'].includes(r.status) ? 'bg-bad-soft text-bad' : 'bg-slate-100 text-slate-500') : 'bg-slate-50 text-slate-400')} key={s.checkpointId} title={`${s.name}${s.mandatory ? '' : ' (optional)'}`}>{s.code}</span>)}
                    </span>
                  ),
                  s: <span className="flex flex-col gap-0.5"><StatusBadge size="sm" tone={PATROL_STATUS[r.status].tone}>{PATROL_STATUS[r.status].label}</StatusBadge>{r.open && ['scheduled', 'in_progress'].includes(r.status) ? <span className="text-[10px] text-info">open now · until {hm(r.endsAt)}</span> : null}</span>,
                  f: r.flags.length ? <span className="flex flex-wrap gap-1">{r.flags.map((f) => <StatusBadge key={f} size="sm" tone="review">{REASON[f] ?? f}</StatusBadge>)}</span> : <span className="text-xs text-slate-300">—</span>,
                }))}
              />
            )}
          </Card>
          {open ? <RoundDetail id={open} onClose={() => setOpen(null)} /> : null}
        </div>
        <div className="space-y-4">
          <Card title={`Alerts${alerts.data?.alerts.length ? ` · ${alerts.data.alerts.length}` : ''}`}>
            {(alerts.data?.alerts ?? []).length === 0 ? <p className="flex items-center gap-2 text-sm text-slate-500"><Bell size={15} /> Nothing needs attention.</p> : alerts.data!.alerts.slice(0, 30).map((a) => (
              <div className="flex items-start gap-3 border-b border-line py-2.5 last:border-0" key={a.id}>
                {a.kind === 'round_missed' ? <AlertTriangle className="mt-0.5 shrink-0 text-bad" size={17} /> : a.kind === 'wrong_qr' ? <ShieldAlert className="mt-0.5 shrink-0 text-review" size={17} /> : <AlertTriangle className="mt-0.5 shrink-0 text-warn" size={17} />}
                <div className="flex-1 text-sm">{a.text}<div className="text-xs text-slate-500">{new Date(a.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })}{a.siteId ? ` · ${siteName(a.siteId)}` : ''}</div></div>
                <Button icon={Check} kind="ghost" onClick={() => void ack(a)} size="sm">Seen</Button>
              </div>
            ))}
          </Card>
          <Card title="Scans saved for review">
            {(review.data?.scans ?? []).length === 0 ? <p className="text-sm text-slate-500">None. A guard can save a scan with weak GPS or from too far away; it does not count until a supervisor decides (review queue comes in M4).</p> : review.data!.scans.slice(0, 20).map((s) => (
              <div className="border-b border-line py-2 text-sm last:border-0" key={s.id}>
                <b>{s.guardName}</b> · <span className="font-mono text-xs">{s.code}</span> · {hm(s.at)}
                <div className="text-xs text-slate-500">{REASON[s.reason ?? ''] ?? s.reason}{s.distanceM != null ? ` · ${s.distanceM} m` : ''}{s.acc != null ? ` · GPS ±${Math.round(s.acc)} m` : ''}{s.note ? ` · “${s.note}”` : ''}</div>
              </div>
            ))}
          </Card>
        </div>
      </div>
    </>
  )
}

function RoundDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const d = useApi<{ round: RoundRow; scans: ScanRow[] }>(`/rounds/${id}`)
  if (!d.data) return null
  const { round, scans } = d.data
  return (
    <Card action={<Button icon={X} kind="ghost" onClick={onClose} size="sm" />} title={`${round.routeName} · ${hm(round.dueAt)} · ${round.ordered ? 'fixed order' : 'any order'}`}>
      {scans.length === 0 ? <p className="text-sm text-slate-500">No scans in this round.</p> : (
        <DataTable
          cols={[{ key: 't', label: 'Time' }, { key: 'c', label: 'Checkpoint' }, { key: 'g', label: 'Guard' }, { key: 'gps', label: 'GPS', align: 'right' }, { key: 'r', label: 'Result' }]}
          rows={scans.map((s) => ({
            t: <span className="text-xs tabular-nums">{hm(s.at)}{s.offline ? ' · offline' : ''}</span>,
            c: <span className="font-mono text-xs font-bold">{s.code}</span>,
            g: <span className="text-xs">{s.guardName}</span>,
            gps: <span className="text-xs tabular-nums">{s.distanceM != null ? `${s.distanceM} m · ±${Math.round(s.acc ?? 0)} m` : '—'}</span>,
            r: <span className="flex flex-wrap gap-1"><StatusBadge size="sm" tone={RESULT[s.result].tone}>{RESULT[s.result].label}</StatusBadge>{s.flags.map((f) => <StatusBadge key={f} size="sm" tone="review">{REASON[f] ?? f}</StatusBadge>)}</span>,
          }))}
        />
      )}
    </Card>
  )
}
