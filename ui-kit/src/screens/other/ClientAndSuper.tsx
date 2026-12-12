import { useState } from 'react'
import { Activity, Building2, CheckCircle2, Download, FileText, Gauge, LogIn, Plus, ShieldCheck, Siren, Timer, Users } from 'lucide-react'
import { AGENCIES, INCIDENTS, PATROLS, PLANS, SITES } from '../../data/mock'
import { INCIDENT_STATUS, SUBSCRIPTION } from '../../lib/status'
import { Button, Card, Field, KpiTile, ProgressRing, StatusBadge, Toggle } from '../../components/ui/basic'
import { DataTable, PatrolRow } from '../../components/ui/rows'
import { MapView, type MapPin as Pin } from '../../components/ui/MapView'
import { PageHead } from '../../components/ui/AppShell'

const S = SITES[0]!
const ONE_SITE: Pin[] = [{ lat: S.lat, lng: S.lng, label: S.name, tone: 'ok', number: 1 }]

/* C1 · Client dashboard — only the client's own sites */
export function ClientDashboard() {
  return (
    <>
      <PageHead actions={<Button icon={Download} kind="ghost" size="sm">Monthly report (PDF)</Button>} sub="Security by Shield Force Security Services · read-only" title="Kota Textiles Pvt Ltd" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiTile icon={Users} label="Guards on duty" sub="as per contract: 2" tone="ok" value="2" />
        <KpiTile icon={Activity} label="Rounds tonight" sub="3 done · 1 in progress" value="3/10" />
        <KpiTile icon={Gauge} label="Compliance" sub="this month" tone="ok" value="96%" />
        <KpiTile icon={Siren} label="Open incidents" sub="1 open · 0 SOS" tone="warn" value="1" />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <Card pad={false} title="Patrols at your site">{PATROLS.filter((p) => p.site === S.name).map((p) => <PatrolRow key={p.id} {...p} />)}</Card>
        <div className="space-y-4">
          <Card title="Unit 2 · Sitapura"><MapView center={[S.lat, S.lng]} fence={S.radius} height={200} pins={ONE_SITE} zoom={16} /></Card>
          <Card title="Incidents">
            {INCIDENTS.filter((i) => i.site === S.name).map((i) => (
              <div className="flex items-center justify-between gap-3 py-1.5" key={i.id}><div><b className="text-sm">{i.title}</b><div className="text-xs text-slate-500">{i.time} · {i.guard}</div></div><StatusBadge size="sm" tone={INCIDENT_STATUS[i.status].tone}>{INCIDENT_STATUS[i.status].label}</StatusBadge></div>
            ))}
          </Card>
        </div>
      </div>
      <Card className="mt-4" title="Monthly compliance">
        <div className="flex flex-wrap items-center gap-6">
          {[['Sep', 91], ['Oct', 94], ['Nov', 95], ['Dec', 96]].map(([m, v]) => <div className="flex flex-col items-center gap-1" key={m as string}><ProgressRing tone="ok" value={v as number} /><span className="text-xs font-semibold text-slate-500">{m as string}</span></div>)}
          <p className="max-w-sm text-xs text-slate-500">Clients see only their own sites, guards and reports. Guard phone numbers and face data are never shown.</p>
        </div>
      </Card>
    </>
  )
}

/* SA1 · Super admin (Jenix) — Guard Patrol product page in the iotsoft.in billing platform */
export function SuperAgencies() {
  return (
    <>
      <PageHead actions={<Button icon={Plus} kind="accent" size="sm">Add agency</Button>} sub="iotsoft.in/superadmin/guard-patrol · same billing platform as FireGuard, HotelQR, EdgeFolio" title="Guard Patrol · Agencies" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <KpiTile icon={Building2} label="Agencies" sub="1 trial · 1 in grace" value="5" />
        <KpiTile icon={Users} label="Active guards" sub="of 290 licensed" value="265" />
        <KpiTile icon={Timer} label="Trials ending" sub="next 7 days" tone="info" value="1" />
        <KpiTile icon={FileText} label="Unpaid" sub="invoices" tone="warn" value="2" />
        <KpiTile icon={ShieldCheck} label="System" sub="API · DB · push · backup" tone="ok" value="OK" />
      </div>
      <Card className="mt-4" pad={false}>
        <DataTable
          cols={[{ key: 'a', label: 'Agency' }, { key: 'p', label: 'Plan' }, { key: 's', label: 'Status' }, { key: 'g', label: 'Guards', align: 'right' }, { key: 'si', label: 'Sites', align: 'right' }, { key: 'r', label: 'Renewal' }, { key: 'm', label: 'Salesman' }, { key: 'x', label: '', align: 'right' }]}
          rows={AGENCIES.map((a) => ({
            a: <span><b className="block">{a.name}</b><span className="text-xs text-slate-500">{a.city}</span></span>,
            p: a.plan,
            s: <StatusBadge size="sm" tone={SUBSCRIPTION[a.state].tone}>{SUBSCRIPTION[a.state].label}</StatusBadge>,
            g: a.guards,
            si: a.sites,
            r: <span className="text-xs">{a.renews}</span>,
            m: <span className="text-xs">{a.salesman}</span>,
            x: <span className="flex justify-end gap-1">{a.state === 'trial' ? <Button kind="ghost" size="sm">Extend</Button> : null}{a.state !== 'active' ? <Button kind="primary" size="sm">Activate</Button> : <Button kind="ghost" size="sm">Suspend</Button>}<Button icon={LogIn} kind="ghost" size="sm">Support login</Button></span>,
          }))}
        />
      </Card>
      <p className="mt-2 text-xs text-slate-500">Support login opens the agency read-only, needs a reason, and is written to the agency's audit log.</p>
    </>
  )
}

/* SA2 · Plans (no prices hard-coded) */
export function SuperPlans() {
  return (
    <>
      <PageHead actions={<Button icon={Plus} kind="accent" size="sm">New plan</Button>} sub="Prices and limits are set here, never in the app" title="Guard Patrol · Plans" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {PLANS.map((p) => (
          <Card key={p.id}>
            <div className="text-lg font-extrabold">{p.name}</div>
            <div className="text-xs text-slate-500">{p.model}</div>
            <div className="mt-2 text-2xl font-extrabold">{p.price}</div>
            <div className="mt-1 text-xs font-semibold text-slate-600">{p.limits}</div>
            <ul className="mt-3 space-y-1 text-sm">{p.features.map((f) => <li className="flex items-center gap-2" key={f}><CheckCircle2 className="text-ok" size={14} /> {f}</li>)}</ul>
          </Card>
        ))}
      </div>
      <Card className="mt-4" title="Edit plan: Standard">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Field label="Billing model"><select className="input"><option>Per guard / month</option><option>Per guard / year</option><option>Per site</option><option>Fixed enterprise</option></select></Field>
          <Field label="Price (₹, excl. GST)"><input className="input" placeholder="set internally" /></Field>
          <Field label="Trial days"><input className="input" defaultValue="90" /></Field>
          <Field label="Grace days after expiry"><input className="input" defaultValue="15" /></Field>
          <Field label="Max guards"><input className="input" defaultValue="as subscribed" /></Field>
          <Field label="Max sites"><input className="input" defaultValue="10" /></Field>
          <Field label="Max admins"><input className="input" defaultValue="5" /></Field>
          <Field label="GST %"><input className="input" defaultValue="18" /></Field>
        </div>
        <div className="mt-3 grid gap-2 md:grid-cols-3">{['Face verification', 'Client dashboard', 'Scheduled reports', 'White-label', 'Payroll export', 'Live tracking'].map((f, i) => <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm" key={f}>{f}<Toggle on={i < 3 || i === 4} /></div>)}</div>
      </Card>
    </>
  )
}

/* SG · Public signup → free trial (FireGuard pattern: billing platform provisions the agency) */
export function SignupPage() {
  const [done, setDone] = useState(false)
  return (
    <div className="grid min-h-[640px] overflow-hidden rounded-3xl border border-line bg-white shadow-card lg:grid-cols-2">
      <div className="flex flex-col justify-between bg-navy p-10 text-white">
        <div className="flex items-center gap-2.5"><span className="grid h-10 w-10 place-items-center rounded-xl bg-amber"><ShieldCheck className="text-navy" size={22} /></span><b className="text-lg">Jenix Guard Patrol</b></div>
        <div>
          <div className="text-3xl font-extrabold leading-tight">Every Guard. Every Round.<br />Every Checkpoint. <span className="text-amber">Verified.</span></div>
          <ul className="mt-5 space-y-2 text-sm text-white/85">{['Face + GPS duty check-in on any Android phone', 'QR checkpoints you print yourself — no hardware to buy', 'Works offline in basements and remote sites', 'Reports your clients trust'].map((t) => <li className="flex gap-2" key={t}><CheckCircle2 className="mt-0.5 shrink-0 text-amber" size={16} /> {t}</li>)}</ul>
        </div>
        <div className="text-xs text-white/50">by IOTSoft.in · Jaipur</div>
      </div>
      <div className="flex flex-col justify-center p-10">
        {!done ? (
          <>
            <div className="text-2xl font-extrabold">Start your 3-month free trial</div>
            <p className="mt-1 text-sm text-slate-500">No card needed. Up to 10 guards and 2 sites.</p>
            <div className="mt-5 space-y-3">
              <Field label="Agency name"><input className="input" defaultValue="Rajputana Guarding Co." /></Field>
              <div className="grid grid-cols-2 gap-3"><Field label="Your name"><input className="input" defaultValue="Bhanwar Singh" /></Field><Field label="Mobile"><input className="input" defaultValue="94140 00000" /></Field></div>
              <Field label="Email"><input className="input" defaultValue="ops@rajputanaguard.in" /></Field>
              <Field label="City"><input className="input" defaultValue="Jodhpur" /></Field>
            </div>
            <Button className="mt-5" full kind="primary" onClick={() => setDone(true)} size="lg">Create my account</Button>
          </>
        ) : (
          <div className="text-center">
            <CheckCircle2 className="mx-auto text-ok" size={64} />
            <div className="mt-3 text-2xl font-extrabold">Your trial is ready</div>
            <p className="mt-1 text-sm text-slate-500">Trial ends 12 Mar 2027 (90 days). Login details are also sent on WhatsApp and email.</p>
            <div className="mx-auto mt-4 max-w-sm rounded-2xl bg-slate-50 p-4 text-left text-sm"><div className="flex justify-between"><span>Login</span><b>ops@rajputanaguard.in</b></div><div className="flex justify-between"><span>Temporary password</span><b className="font-mono">k7Q-x2m-91</b></div></div>
            <Button className="mt-5" kind="accent" size="lg">Open dashboard</Button>
          </div>
        )}
      </div>
    </div>
  )
}
