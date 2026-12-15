import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Activity, AlertTriangle, Download, Gauge, MapPinned, Plus, RefreshCw, ShieldAlert, ShieldCheck, Siren, UserCog, Users, WifiOff } from 'lucide-react'
import { AlertRow, Button, Card, EmptyState, KpiTile, MapView, PageHead, PatrolRow, ProgressRing, StatusBadge, Tabs, type MapPin } from '@jgp/ui'
import { INCIDENT_STATUS, can, type IncidentStatus, type PatrolStatus } from '@jgp/shared'
import { download } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/useApi'
import { FormError } from './FormError'
import { SetupGuide } from './SetupGuide'
import { InstallCard } from './InstallCard'
import type { SubscriptionInfo } from './types'

type Dash = {
  at: string; today: string
  kpi: { onDuty: number; guards: number | null; roundsDone: number; roundsEnded: number; roundsTotal: number; inProgress: number; missed: number; flags: number | null; incidentsOpen: number; sosActive: number; offline: number | null; monthCompliance: number | null }
  patrols: Array<{ id: string; route: string; site: string; guard: string; window: string; status: PatrolStatus; done: number; total: number; flags: number; now: boolean }>
  alerts: Array<{ id: string; kind: string; text: string; site: string; time: string; tone: 'bad' | 'warn' | 'review' | 'info' }>
  sites: Array<{ id: string; name: string; lat: number; lng: number; radiusM: number; onDuty: number; compliance: number | null }>
  incidents: Array<{ id: string; title: string; status: IncidentStatus; site: string; guard: string; time: string }>
  months: Array<{ month: string; compliance: number | null }>
}

const REFRESH_MS = 15_000
type Tone = 'ok' | 'warn' | 'bad' | 'idle'
const tone = (c: number | null): Tone => (c === null ? 'idle' : c >= 90 ? 'ok' : c >= 85 ? 'warn' : 'bad')
const sitePins = (sites: Dash['sites']): MapPin[] => sites.map((s, i) => ({ lat: s.lat, lng: s.lng, number: i + 1, label: `${s.name}${s.compliance !== null ? ` · ${s.compliance}%` : ''}`, tone: tone(s.compliance) }))
const center = (sites: Dash['sites']): [number, number] => (sites.length ? [sites.reduce((a, s) => a + s.lat, 0) / sites.length, sites.reduce((a, s) => a + s.lng, 0) / sites.length] : [26.9, 75.8])
const monthLabel = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('en-IN', { month: 'short' })

/** Live dashboard: kit A1 for agency / supervisor, kit C1 for clients. Refreshes every 15 s while the tab is visible. */
export function OverviewPage({ info }: { info: SubscriptionInfo | null }) {
  const { me, brand } = useAuth()
  const nav = useNavigate()
  const d = useApi<Dash>('/dashboard')
  const reload = d.reload
  const [tab, setTab] = useState<'now' | 'today'>('now')
  const [err, setErr] = useState<unknown>(null)
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') void reload() }, REFRESH_MS)
    return () => clearInterval(t)
  }, [reload])
  if (!me) return null
  const x = d.data
  const title = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  const live = <Button icon={RefreshCw} kind="subtle" onClick={() => void reload()} size="sm">Live · 15 s</Button>

  if (me.role === 'client') {
    const monthPdf = async () => {
      if (!x) return
      setErr(null)
      try { await download(`/reports/client_compliance?from=${x.today.slice(0, 7)}-01&to=${x.today}&format=pdf`, `compliance-${x.today.slice(0, 7)}.pdf`) } catch (e) { setErr(e) }
    }
    return (
      <>
        <PageHead actions={<><Button icon={Download} kind="ghost" onClick={() => void monthPdf()} size="sm">Monthly report (PDF)</Button>{live}</>} sub={`Security by ${brand?.name ?? 'your agency'} · read-only`} title={me.name} />
        <InstallCard />
        <div className="mb-3"><FormError error={err ?? d.error} /></div>
        {x ? <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiTile icon={Users} label="Guards on duty" sub={`at ${x.sites.length} site${x.sites.length === 1 ? '' : 's'}`} tone="ok" value={x.kpi.onDuty} />
            <KpiTile icon={Activity} label="Rounds tonight" sub={`${x.kpi.roundsDone} done · ${x.kpi.inProgress} in progress`} value={`${x.kpi.roundsDone}/${x.kpi.roundsTotal}`} />
            <KpiTile icon={Gauge} label="Compliance" sub="this month" tone={tone(x.kpi.monthCompliance)} value={x.kpi.monthCompliance !== null ? `${x.kpi.monthCompliance}%` : '—'} />
            <KpiTile icon={Siren} label="Open incidents" sub={`${x.kpi.incidentsOpen} open · ${x.kpi.sosActive} SOS`} tone={x.kpi.incidentsOpen || x.kpi.sosActive ? 'warn' : 'ok'} value={x.kpi.incidentsOpen} />
          </div>
          <div className="mt-4 grid gap-4 xl:grid-cols-[1.3fr_1fr]">
            <Card pad={false} title={x.sites.length === 1 ? 'Patrols at your site' : 'Patrols at your sites'}>
              {x.patrols.length ? x.patrols.slice(0, 12).map((p) => <PatrolRow key={p.id} {...p} />) : <div className="p-4"><EmptyState icon={ShieldCheck} text="Rounds of tonight appear here as the guards patrol." title="No rounds yet" /></div>}
            </Card>
            <div className="space-y-4">
              {x.sites.length ? <Card title={x.sites.length === 1 ? x.sites[0]!.name : 'Your sites'}><MapView center={center(x.sites)} fence={x.sites.length === 1 ? x.sites[0]!.radiusM : undefined} height={200} pins={sitePins(x.sites)} zoom={x.sites.length === 1 ? 16 : 11} /></Card> : null}
              <Card title="Incidents">
                {x.incidents.length ? x.incidents.map((i) => (
                  <div className="flex items-center justify-between gap-3 py-1.5" key={i.id}><div><b className="text-sm">{i.title}</b><div className="text-xs text-slate-500">{i.time} · {i.guard}</div></div><StatusBadge size="sm" tone={INCIDENT_STATUS[i.status].tone}>{INCIDENT_STATUS[i.status].label}</StatusBadge></div>
                )) : <p className="text-sm text-slate-500">No open incidents.</p>}
              </Card>
            </div>
          </div>
          <Card className="mt-4" title="Monthly compliance">
            <div className="flex flex-wrap items-center gap-6">
              {x.months.map((m) => <div className="flex flex-col items-center gap-1" key={m.month}><ProgressRing label={m.compliance !== null ? `${m.compliance}%` : '—'} tone={tone(m.compliance)} value={m.compliance ?? 0} /><span className="text-xs font-semibold text-slate-500">{monthLabel(m.month)}</span></div>)}
              <p className="max-w-sm text-xs text-slate-500">You see only your own sites, guards and reports. Guard phone numbers and face data are never shown.</p>
            </div>
          </Card>
        </> : null}
      </>
    )
  }

  const admin = can(me.role, 'users.manage')
  const patrols = (x?.patrols ?? []).filter((p) => tab === 'today' || p.now)
  const nowCount = (x?.patrols ?? []).filter((p) => p.now).length
  const pctDone = x && x.kpi.roundsEnded ? Math.round((x.kpi.roundsDone / x.kpi.roundsEnded) * 100) : null
  const empty = x && !x.sites.length
  return (
    <>
      <PageHead
        actions={<>{admin ? <Button icon={Plus} kind="accent" onClick={() => nav('/guards?add=1')} size="sm">Add guard</Button> : null}<Button icon={Download} kind="ghost" onClick={() => nav('/reports')} size="sm">Reports</Button>{live}</>}
        sub={`Tonight · ${title} · ${me.role === 'supervisor' ? 'your sites' : 'all sites'}`}
        title="Operations"
      />
      <SetupGuide />
      <InstallCard />
      <div className="mb-3"><FormError error={d.error} /></div>
      {x ? <>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-7">
          <KpiTile icon={Users} label="On duty" sub={x.kpi.guards !== null ? `of ${x.kpi.guards} guards` : ''} tone="ok" value={x.kpi.onDuty} />
          <KpiTile icon={Activity} label="Patrol done" sub={`${x.kpi.roundsDone} of ${x.kpi.roundsEnded} rounds`} value={pctDone !== null ? `${pctDone}%` : '—'} />
          <KpiTile icon={AlertTriangle} label="Missed" sub="rounds tonight" tone={x.kpi.missed ? 'bad' : 'ok'} value={x.kpi.missed} />
          <KpiTile icon={ShieldAlert} label="Flags" sub="need review" tone={x.kpi.flags ? 'review' : 'ok'} value={x.kpi.flags ?? 0} />
          <KpiTile icon={AlertTriangle} label="Incidents" sub="open" tone={x.kpi.incidentsOpen ? 'warn' : 'ok'} value={x.kpi.incidentsOpen} />
          <KpiTile icon={Siren} label="SOS" sub="active now" tone={x.kpi.sosActive ? 'bad' : 'ok'} value={x.kpi.sosActive} />
          <KpiTile icon={WifiOff} label="Offline" sub="phones > 30 min" tone={x.kpi.offline ? 'warn' : 'ok'} value={x.kpi.offline ?? 0} />
        </div>
        {empty ? (
          <Card className="mt-4" title="Getting started">
            {admin ? (
              <ol className="space-y-2 text-sm text-slate-700">
                <li className="flex gap-2"><MapPinned className="mt-0.5 shrink-0 text-ok" size={16} /> Add each premises under <b>Sites</b>, then its <b>Checkpoints</b> (print the QR labels) and <b>Routes</b> (when rounds happen).</li>
                <li className="flex gap-2"><Users className="mt-0.5 shrink-0 text-ok" size={16} /> Add guards under <b>Guards</b>; their first login links their phone, then approve their face.</li>
                <li className="flex gap-2"><UserCog className="mt-0.5 shrink-0 text-ok" size={16} /> Add supervisors and client logins under <b>Team &amp; clients</b>.</li>
                {info ? <li className="flex gap-2 text-slate-500"><ShieldCheck className="mt-0.5 shrink-0" size={16} /> Plan: {info.usage.guards} of {info.limits.guards} guards, {info.usage.sites} of {info.limits.sites} sites.</li> : null}
              </ol>
            ) : <EmptyState icon={MapPinned} text="Your agency admin assigns sites to you. Patrols, incidents and alerts of those sites show here." title="No sites assigned yet" />}
          </Card>
        ) : (
          <div className="mt-4 grid gap-4 xl:grid-cols-[1.4fr_1fr]">
            <Card action={<Tabs onChange={setTab} options={[{ value: 'now', label: 'Now', count: nowCount }, { value: 'today', label: 'Tonight' }]} value={tab} />} pad={false} title="Patrols">
              {patrols.length ? patrols.slice(0, 15).map((p) => <PatrolRow key={p.id} {...p} />) : <div className="p-4"><EmptyState icon={ShieldCheck} text={tab === 'now' ? 'No round is open right now.' : 'No rounds tonight yet.'} title="Nothing here" /></div>}
            </Card>
            <div className="space-y-4">
              <Card pad={false} title="Alerts">{x.alerts.length ? x.alerts.map((a) => <AlertRow key={a.id} {...a} />) : <p className="p-4 text-sm text-slate-500">No open alerts.</p>}</Card>
              <Card title="Sites · compliance tonight"><MapView center={center(x.sites)} height={230} pins={sitePins(x.sites)} zoom={x.sites.length === 1 ? 15 : 10} /></Card>
            </div>
          </div>
        )}
        <p className="mt-3 text-right text-[11px] text-slate-400">Updated {new Date(x.at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}</p>
      </> : null}
    </>
  )
}
