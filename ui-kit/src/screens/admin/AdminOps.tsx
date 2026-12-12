import { useMemo, useState } from 'react'
import {
  Activity, AlertTriangle, Ban, CalendarClock, CheckCircle2, Download, GripVertical, MapPin, Moon, Plus, Printer, QrCode, RefreshCw,
  ScanFace, ShieldAlert, Siren, Smartphone, Upload, Users, WifiOff,
} from 'lucide-react'
import { ALERTS, CHECKPOINTS, GUARDS, PATROLS, SITES, SITE_EMERGENCY, type EmergencyContact } from '../../data/mock'
import { DUTY_STATUS } from '../../lib/status'
import { Avatar, Button, Card, Field, KpiTile, ProgressRing, StatusBadge, Tabs, Toggle, cx } from '../../components/ui/basic'
import { AlertRow, DataTable, PatrolRow } from '../../components/ui/rows'
import { MapView, type MapPin as Pin } from '../../components/ui/MapView'
import { QrLabel } from '../../components/ui/QrLabel'
import { PageHead } from '../../components/ui/AppShell'

const SITE = SITES[0]!
const SITE_CENTER: [number, number] = [SITE.lat, SITE.lng]
const CP_PINS: Pin[] = CHECKPOINTS.map((c, i) => ({
  lat: SITE.lat + c.dLat, lng: SITE.lng + c.dLng, label: `${i + 1}. ${c.name} (${c.radius} m)`, number: i + 1, radius: c.radius,
  tone: c.status === 'done' ? 'ok' : c.status === 'next' ? 'warn' : c.indoor ? 'info' : 'brand',
}))
const CP_PATH: Array<[number, number]> = CHECKPOINTS.map((c) => [SITE.lat + c.dLat, SITE.lng + c.dLng])
const SITE_PINS: Pin[] = SITES.map((s, i) => ({ lat: s.lat, lng: s.lng, label: `${s.name} · ${s.compliance}%`, number: i + 1, tone: s.compliance >= 90 ? 'ok' : s.compliance >= 85 ? 'warn' : 'bad' }))

/* A1 · Live dashboard */
export function AdminDashboard() {
  return (
    <>
      <PageHead actions={<><Button icon={Download} kind="ghost" size="sm">Export</Button><Button icon={RefreshCw} kind="subtle" size="sm">Live · 15 s</Button></>} sub="Tonight · 12 Dec 2026 · all sites" title="Operations" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-7">
        <KpiTile icon={Users} label="On duty" sub="of 41 guards" tone="ok" value="28" />
        <KpiTile icon={Activity} label="Patrol done" sub="62 of 69 rounds" value="90%" />
        <KpiTile icon={AlertTriangle} label="Missed" sub="rounds today" tone="bad" value="2" />
        <KpiTile icon={ShieldAlert} label="Flags" sub="need review" tone="review" value="3" />
        <KpiTile icon={AlertTriangle} label="Incidents" sub="open" tone="warn" value="2" />
        <KpiTile icon={Siren} label="SOS" sub="active now" tone="ok" value="0" />
        <KpiTile icon={WifiOff} label="Offline" sub="phones > 30 min" tone="warn" value="1" />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Card action={<Tabs onChange={() => undefined} options={[{ value: 'now', label: 'Now', count: 3 }, { value: 'today', label: 'Today' }]} value="now" />} pad={false} title="Patrols">
          {PATROLS.slice(0, 7).map((p) => <PatrolRow key={p.id} {...p} />)}
        </Card>
        <div className="space-y-4">
          <Card pad={false} title="Alerts">{ALERTS.map((a) => <AlertRow key={a.id} {...a} />)}</Card>
          <Card title="Sites · compliance tonight"><MapView center={[26.79, 75.82]} height={230} pins={SITE_PINS} zoom={10} /></Card>
        </div>
      </div>
    </>
  )
}

/* A2 · Site detail: map, geofence, checkpoints, GPS rules */
export function AdminSite() {
  return (
    <>
      <PageHead actions={<Button icon={Plus} kind="accent" size="sm">Add checkpoint</Button>} sub={`${SITE.client} · ${SITE.shift}`} title={SITE.name} />
      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Card title="Map · geofence and checkpoints"><MapView center={SITE_CENTER} fence={SITE.radius} height={420} path={CP_PATH} pins={CP_PINS} /></Card>
        <div className="space-y-4">
          <Card title="Location rules">
            <div className="space-y-3">
              <Field hint="Guard must be inside this to check in" label="Attendance geofence radius (m)"><input className="input" defaultValue={150} type="number" /></Field>
              <Field hint="Each checkpoint can override this" label="Default checkpoint radius (m)"><input className="input" defaultValue={25} type="number" /></Field>
              <Field hint="Worse than this = 'weak GPS', not 'out of range'" label="Minimum GPS accuracy (m)"><input className="input" defaultValue={30} type="number" /></Field>
              <Row label="Indoor / basement exceptions" on sub="Basement Electrical Room: QR + photo, GPS relaxed" />
              <Row label="Block mock-location apps" on sub="Scan refused + flag raised" />
            </div>
          </Card>
          <EmergencyCard />
        </div>
      </div>
    </>
  )
}

/** Emergency numbers differ by state / city in India, so the admin enters them per site. */
function EmergencyCard() {
  const [rows, setRows] = useState<EmergencyContact[]>(SITE_EMERGENCY)
  const set = (i: number, patch: Partial<EmergencyContact>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  return (
    <Card action={<Button icon={Plus} kind="ghost" onClick={() => setRows([...rows, { label: '', number: '', onSos: true }])} size="sm">Add number</Button>} title="Emergency numbers">
      <p className="mb-3 text-xs text-slate-500">Numbers differ by state and city — enter the local police, fire and ambulance numbers for this site. Ticked numbers appear as one-tap call buttons on the guard's SOS screen (work without internet).</p>
      <div className="mb-1 grid grid-cols-[1fr_120px_70px_28px] gap-2 text-[11px] font-bold text-slate-500"><span>Name</span><span>Number</span><span className="text-center">On SOS</span><span /></div>
      <div className="space-y-2">
        {rows.map((r, i) => (
          <div className="grid grid-cols-[1fr_120px_70px_28px] items-center gap-2" key={i}>
            <input className="input" onChange={(e) => set(i, { label: e.target.value })} placeholder="e.g. Sitapura police station" value={r.label} />
            <input className="input" inputMode="tel" onChange={(e) => set(i, { number: e.target.value })} placeholder="number" value={r.number} />
            <span className="flex justify-center"><Toggle on={r.onSos} onChange={(v) => set(i, { onSos: v })} /></span>
            <button className="text-slate-400 hover:text-bad" onClick={() => setRows(rows.filter((_, j) => j !== i))} title="Remove" type="button"><Ban size={15} /></button>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-slate-500">Up to 4 numbers can be ticked for the SOS screen. Agency-wide defaults can be set in Settings and changed per site here.</p>
    </Card>
  )
}

function Row({ label, sub, on }: { label: string; sub?: string; on: boolean }) {
  const [v, setV] = useState(on)
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <div><div className="text-sm font-semibold">{label}</div>{sub ? <div className="text-xs text-slate-500">{sub}</div> : null}</div>
      <Toggle on={v} onChange={setV} />
    </div>
  )
}

/* A3 · Checkpoints + QR labels (download, bulk print, replace, revoke) */
export function AdminCheckpoints() {
  const tokens = useMemo(() => CHECKPOINTS.map((c, i) => `JGP1.${c.code}.k${(i * 7919 + 104729).toString(36)}Xq`), [])
  return (
    <>
      <PageHead actions={<><Button icon={Upload} kind="ghost" size="sm">Bulk add (Excel)</Button><Button icon={Printer} kind="accent" size="sm">Print all labels (PDF)</Button></>} sub="8 of 200 checkpoints used (plan limit)" title="Checkpoints · Kota Textiles — Unit 2" />
      <Card pad={false}>
        <DataTable
          cols={[{ key: 'code', label: 'Code', w: '90px' }, { key: 'name', label: 'Checkpoint' }, { key: 'radius', label: 'Radius', align: 'right' }, { key: 'tags', label: 'Type' }, { key: 'qr', label: 'QR label' }, { key: 'act', label: '', align: 'right' }]}
          rows={CHECKPOINTS.map((c, i) => ({
            code: <span className="font-mono text-xs font-bold">{c.code}</span>,
            name: <span className="font-semibold">{c.name}</span>,
            radius: `${c.radius} m`,
            tags: <span className="flex gap-1">{c.critical ? <StatusBadge size="sm" tone="bad">Critical</StatusBadge> : null}{c.indoor ? <StatusBadge size="sm" tone="info">Indoor</StatusBadge> : null}{!c.critical && !c.indoor ? <span className="text-xs text-slate-400">Standard</span> : null}</span>,
            qr: i === 6 ? <StatusBadge size="sm" tone="warn">Replaced 2 Dec · v2</StatusBadge> : <StatusBadge size="sm" tone="ok">Active · v1</StatusBadge>,
            act: <span className="flex justify-end gap-1"><Button icon={Download} kind="ghost" size="sm" /><Button icon={RefreshCw} kind="ghost" size="sm">Replace</Button><Button icon={Ban} kind="ghost" size="sm" /></span>,
          }))}
        />
      </Card>
      <div className="mt-4 flex items-center justify-between"><h3 className="h-sec">Print sheet preview (A4 · 8 labels)</h3><span className="text-xs text-slate-500">QR holds only a random token — no names or site data</span></div>
      <div className="mt-3 flex flex-wrap gap-3 rounded-2xl border border-dashed border-slate-300 bg-white p-4">
        {CHECKPOINTS.slice(0, 4).map((c, i) => <QrLabel code={c.code} key={c.id} name={c.name} site={SITE.name} token={tokens[i]!} />)}
      </div>
    </>
  )
}

/* A4 · Route + schedule builder */
export function AdminRoutes() {
  const [seq, setSeq] = useState<'fixed' | 'flexible'>('fixed')
  return (
    <>
      <PageHead actions={<Button icon={CheckCircle2} kind="accent" size="sm">Save route</Button>} sub="Kota Textiles — Unit 2" title="Route: Night Round A" />
      <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
        <Card action={<Tabs onChange={setSeq} options={[{ value: 'fixed', label: 'Fixed order' }, { value: 'flexible', label: 'Any order' }]} value={seq} />} pad={false} title="Checkpoints in this route">
          {CHECKPOINTS.map((c, i) => (
            <div className="flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-0" key={c.id}>
              <GripVertical className="text-slate-300" size={16} />
              <span className="grid h-7 w-7 place-items-center rounded-full bg-navy text-xs font-bold text-white">{seq === 'fixed' ? i + 1 : '•'}</span>
              <span className="flex-1 text-sm font-semibold">{c.name}</span>
              <span className="text-xs text-slate-500">Mandatory</span>
              <Toggle on={i !== 7} />
            </div>
          ))}
        </Card>
        <div className="space-y-4">
          <Card title="Schedule">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Shift window"><input className="input" defaultValue="22:00 → 06:00 (next day)" /></Field>
              <Field label="Repeat every"><select className="input"><option>60 minutes</option><option>30 minutes</option><option>2 hours</option><option>Custom times</option></select></Field>
              <Field label="Grace period"><input className="input" defaultValue="10 min" /></Field>
              <Field label="Round duration"><input className="input" defaultValue="min 15 · max 45 min" /></Field>
              <Field label="Assigned to"><select className="input"><option>Night shift guards (2)</option><option>Ramesh Kumar</option><option>Suresh Meena</option></select></Field>
              <Field label="Days"><input className="input" defaultValue="Every day" /></Field>
            </div>
            <div className="mt-3 space-y-1">
              <Row label="Random extra rounds" on sub="2 surprise rounds per night, time hidden from guards" />
              <Row label="Random face check" on sub="On 1 in 4 rounds, at a random checkpoint" />
              <Row label="Checkpoint photo required" on={false} sub="Guard must take a photo at each critical checkpoint" />
            </div>
          </Card>
          <Card title="Tonight's generated rounds">
            <div className="flex flex-wrap gap-1.5">
              {['22:00', '23:00', '00:00', '01:00', '01:37 R', '02:00', '03:00', '04:00', '04:52 R', '05:00'].map((t, i) => (
                <span className={cx('rounded-lg px-2.5 py-1 text-xs font-bold', i < 1 ? 'bg-info-soft text-info' : t.endsWith('R') ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600')} key={t}>{t.replace(' R', ' · random')}</span>
              ))}
            </div>
            <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500"><Moon size={13} /> Crosses midnight: all rounds belong to the 12 Dec night shift.</p>
          </Card>
        </div>
      </div>
    </>
  )
}

/* A5 · Guards + face enrolment approval */
export function AdminGuards() {
  return (
    <>
      <PageHead actions={<><Button icon={Upload} kind="ghost" size="sm">Import Excel</Button><Button icon={Plus} kind="accent" size="sm">Add guard</Button></>} sub="41 of 60 guard licences used" title="Guards" />
      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card pad={false}>
          <DataTable
            cols={[{ key: 'g', label: 'Guard' }, { key: 'site', label: 'Site · shift' }, { key: 'duty', label: 'Status' }, { key: 'face', label: 'Face' }, { key: 'dev', label: 'Phone' }]}
            rows={GUARDS.map((g) => ({
              g: <span className="flex items-center gap-2.5"><Avatar name={g.name} size={30} /><span><b className="block text-sm">{g.name}</b><span className="text-xs text-slate-500">{g.empId} · {g.phone}</span></span></span>,
              site: <span className="text-xs"><b className="block text-navy">{g.site}</b>{g.shift}</span>,
              duty: <StatusBadge size="sm" tone={DUTY_STATUS[g.duty].tone}>{DUTY_STATUS[g.duty].label}</StatusBadge>,
              face: g.face === 'enrolled' ? <StatusBadge size="sm" tone="ok">Enrolled</StatusBadge> : g.face === 'pending_approval' ? <StatusBadge size="sm" tone="review">Approve</StatusBadge> : <StatusBadge size="sm" tone="idle">Not enrolled</StatusBadge>,
              dev: <span className="flex items-center gap-1 text-xs text-slate-600"><Smartphone size={13} /> {g.device}</span>,
            }))}
          />
        </Card>
        <Card title="Face enrolment waiting for approval">
          <div className="flex items-center gap-3"><Avatar name="Arjun Yadav" tone="review" /><div><b>Arjun Yadav</b><div className="text-xs text-slate-500">SF-1162 · enrolled by Supervisor Naresh · 12 Dec 11:20</div></div></div>
          <div className="mt-3 grid grid-cols-3 gap-2">{['Front', 'Left', 'Right'].map((v) => <div className="grid h-24 place-items-center rounded-xl bg-slate-200 text-[11px] font-semibold text-slate-500" key={v}>{v}</div>)}</div>
          <div className="mt-3 space-y-1 text-xs text-slate-600">
            <div className="flex items-center gap-2"><CheckCircle2 className="text-ok" size={14} /> Liveness passed (2 blinks)</div>
            <div className="flex items-center gap-2"><CheckCircle2 className="text-ok" size={14} /> One face in frame · good light</div>
            <div className="flex items-center gap-2"><ScanFace className="text-navy" size={14} /> Stored as encrypted face template on phone + server (no raw photos kept)</div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2"><Button full kind="ghost">Ask to redo</Button><Button full kind="primary">Approve</Button></div>
        </Card>
      </div>
    </>
  )
}

export function AdminPatrolSummary() {
  return (
    <Card title="Today by site">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {SITES.map((s) => (
          <div className="flex items-center gap-3" key={s.id}>
            <ProgressRing tone={s.compliance >= 90 ? 'ok' : s.compliance >= 85 ? 'warn' : 'bad'} value={s.compliance} />
            <div><div className="text-sm font-bold">{s.name}</div><div className="flex items-center gap-1 text-xs text-slate-500"><MapPin size={11} /> {s.checkpoints} checkpoints · <CalendarClock size={11} /> {s.guards} guards</div></div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2 text-xs text-slate-500"><QrCode size={13} /> Compliance = verified checkpoint scans ÷ scheduled scans</div>
    </Card>
  )
}
