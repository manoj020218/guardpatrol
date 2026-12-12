import type { ReactNode } from 'react'
import {
  ArrowRight, Building2, CheckCircle2, ClipboardList, CloudUpload, CreditCard, Fingerprint, LayoutDashboard, MapPin, QrCode, ScanFace,
  Shield, ShieldAlert, Siren, Smartphone, Users, Wifi,
} from 'lucide-react'
import { Avatar, Banner, Button, Card, KpiTile, ProgressBar, ProgressRing, StatusBadge, StatusDot, Tabs, Toggle, VerifyChip, cx } from '../components/ui/basic'
import { AlertRow, CheckpointStep, PatrolRow, Timeline } from '../components/ui/rows'
import { ConnStrip, SosButton } from '../components/ui/mobile'
import { QrLabel } from '../components/ui/QrLabel'
import { DUTY_STATUS, INCIDENT_STATUS, PATROL_STATUS, SOS_STATUS, SUBSCRIPTION, type Tone } from '../lib/status'
import { useState } from 'react'

/* ---------------- Overview (cover page for the client) ---------------- */
export function OverviewPage({ go }: { go: (p: string) => void }) {
  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-3xl bg-navy p-8 text-white shadow-card md:p-10">
        <div className="flex items-center gap-3"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-amber"><Shield className="text-navy" size={26} /></span><div><div className="text-2xl font-extrabold">Jenix Guard Patrol</div><div className="text-sm text-white/60">UI / UX toolkit for approval · v0.1 · 12 Dec 2026</div></div></div>
        <div className="mt-6 max-w-3xl text-3xl font-extrabold leading-tight md:text-4xl">Every Guard. Every Round. Every Checkpoint. <span className="text-amber">Verified.</span></div>
        <p className="mt-3 max-w-2xl text-white/75">Guard tour patrolling and security workforce management on ordinary Android phones — face check-in, QR checkpoints and GPS proof, with no special patrol hardware.</p>
        <div className="mt-6 flex flex-wrap gap-2"><Button kind="accent" onClick={() => go('guard')} size="lg">Try the guard app</Button><Button className="!bg-white/10 !text-white !border-white/20" kind="ghost" onClick={() => go('flows')} size="lg">See the flows</Button></div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        {[
          ['guard', 'Guard app', 'Android · 16 screens', Smartphone],
          ['supervisor', 'Supervisor', 'Android · 4 screens', Users],
          ['admin', 'Agency admin', 'Web · 11 screens', LayoutDashboard],
          ['client', 'Client', 'Web · read-only', Building2],
          ['super', 'Super admin', 'Billing · plans · signup', CreditCard],
        ].map(([k, t, s, I]) => {
          const Icon = I as typeof Shield
          return (
            <button className="card group p-5 text-left transition hover:-translate-y-0.5" key={k as string} onClick={() => go(k as string)} type="button">
              <Icon className="text-amber-600" size={26} />
              <div className="mt-3 font-extrabold">{t as string}</div>
              <div className="text-sm text-slate-500">{s as string}</div>
              <div className="mt-3 flex items-center gap-1 text-xs font-bold text-navy">Open <ArrowRight className="transition group-hover:translate-x-1" size={13} /></div>
            </button>
          )
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="What this toolkit is">
          <ul className="space-y-2 text-sm text-slate-700">
            <li className="flex gap-2"><CheckCircle2 className="mt-0.5 shrink-0 text-ok" size={16} /> Every screen the product will have, with demo data, for approval before development.</li>
            <li className="flex gap-2"><CheckCircle2 className="mt-0.5 shrink-0 text-ok" size={16} /> Built with the same code (React + Tailwind) the real app uses — approved screens are reused as they are, not redrawn.</li>
            <li className="flex gap-2"><CheckCircle2 className="mt-0.5 shrink-0 text-ok" size={16} /> Maps are real OpenStreetMap; QR labels are real, scannable codes.</li>
            <li className="flex gap-2"><CheckCircle2 className="mt-0.5 shrink-0 text-ok" size={16} /> Grey "Demo:" buttons exist only here, to show every result of a scan or face check.</li>
          </ul>
        </Card>
        <Card title="Built on proven Jenix modules">
          <div className="space-y-2.5 text-sm">
            {[
              [ScanFace, 'Face check-in with liveness', 'EdgeFolio face module (on-phone, MobileFaceNet, blink / head-turn)'],
              [MapPin, 'GPS, geofence, offline queue', 'EdgeFolio / Jenix location plugin'],
              [QrCode, 'Printable QR labels', 'HotelQR / QRunlock label printing'],
              [CreditCard, 'Subscriptions & payments', 'iotsoft.in billing platform (as FireGuard)'],
              [ClipboardList, 'Payroll-ready attendance export', 'EdgeFolio payroll format'],
              [Fingerprint, 'New for this product', 'Live QR scanner (camera only) + patrol engine'],
            ].map(([I, a, b]) => {
              const Icon = I as typeof Shield
              return <div className="flex items-start gap-3" key={a as string}><Icon className="mt-0.5 shrink-0 text-navy" size={17} /><div><b>{a as string}</b><div className="text-xs text-slate-500">{b as string}</div></div></div>
            })}
          </div>
        </Card>
      </div>
    </div>
  )
}

/* ---------------- Flows ---------------- */
function Step({ icon: Icon, title, sub, tone = 'idle' }: { icon: typeof Shield; title: string; sub?: string; tone?: Tone }) {
  const bg: Record<Tone, string> = { ok: 'bg-ok-soft text-ok', warn: 'bg-warn-soft text-warn', bad: 'bg-bad-soft text-bad', info: 'bg-info-soft text-info', review: 'bg-review-soft text-review', idle: 'bg-navy-50 text-navy' }
  return (
    <div className="flex w-[150px] shrink-0 flex-col items-center text-center">
      <span className={cx('grid h-12 w-12 place-items-center rounded-2xl', bg[tone])}><Icon size={22} /></span>
      <div className="mt-2 text-xs font-bold text-navy">{title}</div>
      {sub ? <div className="text-[10.5px] leading-snug text-slate-500">{sub}</div> : null}
    </div>
  )
}
function Chain({ children }: { children: ReactNode[] }) {
  return (
    <div className="flex items-start gap-1 overflow-x-auto pb-2">
      {children.map((c, i) => (
        <div className="flex items-start" key={i}>{c}{i < children.length - 1 ? <ArrowRight className="mt-3.5 shrink-0 text-slate-300" size={18} /> : null}</div>
      ))}
    </div>
  )
}

export function FlowsPage() {
  return (
    <div className="space-y-4">
      <div><h1 className="h-page">User flows</h1><p className="text-sm text-slate-500">How each job moves through the system. Colours follow the status rules on the Components page.</p></div>
      <Card title="1 · Guard duty (one shift)">
        <Chain>{[
          <Step icon={Smartphone} key="1" sub="mobile + PIN" title="Log in" />,
          <Step icon={ScanFace} key="2" sub="liveness + match" title="Face check-in" tone="info" />,
          <Step icon={MapPin} key="3" sub="inside geofence" title="GPS check" tone="info" />,
          <Step icon={QrCode} key="4" sub="repeat per round" title="Scan checkpoints" tone="warn" />,
          <Step icon={ScanFace} key="5" sub="1 in N rounds" title="Random face check" tone="info" />,
          <Step icon={ClipboardList} key="6" sub="notes + checklist" title="Handover" />,
          <Step icon={CheckCircle2} key="7" sub="face again" title="Check-out" tone="ok" />,
        ]}</Chain>
      </Card>
      <Card title="2 · What happens on every QR scan">
        <div className="grid gap-3 md:grid-cols-5">
          {[
            ['QR valid?', 'Unknown, revoked or other-site QR → refused, flagged', 'bad'],
            ['GPS accurate?', 'Worse than ±30 m → "weak GPS" (amber), save for review with photo', 'warn'],
            ['Inside radius?', 'Accurate but too far → "too far", try again; not verified', 'bad'],
            ['Order & speed OK?', 'Out of order / too fast / mock location → saved + flagged for supervisor', 'review'],
            ['Verified', 'Green. Stored with event ID; offline scans upload later, no duplicates', 'ok'],
          ].map(([q, a, tone], i) => (
            <div className={cx('rounded-2xl p-3', { ok: 'bg-ok-soft', warn: 'bg-warn-soft', bad: 'bg-bad-soft', review: 'bg-review-soft' }[tone as 'ok'])} key={q}>
              <div className="text-xs font-bold text-slate-500">Check {i + 1}</div>
              <div className="font-extrabold text-navy">{q}</div>
              <div className="mt-1 text-xs text-slate-700">{a}</div>
            </div>
          ))}
        </div>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="3 · SOS and escalation">
          <Timeline items={[
            { title: 'Guard holds SOS 3 s', time: '0 s', by: 'GPS + time captured; call buttons shown at once (work offline)', tone: 'bad' },
            { title: 'Delivered to server', time: '~1 s', by: 'Guard sees "Delivered" only after server confirms', tone: 'info' },
            { title: 'Supervisor alarm (push + full screen)', time: '~2 s', tone: 'warn' },
            { title: 'No acknowledge → agency admin', time: '2 min', tone: 'warn' },
            { title: 'Still no acknowledge → client (if enabled)', time: '5 min', tone: 'idle' },
            { title: 'Acknowledged → resolved with note', time: '—', tone: 'ok' },
          ]} />
        </Card>
        <Card title="4 · Incident lifecycle">
          <Chain>{(['open', 'acknowledged', 'investigating', 'resolved', 'closed'] as const).map((s) => <Step icon={Siren} key={s} title={INCIDENT_STATUS[s].label} tone={INCIDENT_STATUS[s].tone} />)}</Chain>
          <p className="mt-2 text-xs text-slate-500">Each step keeps who, when and notes. The client sees incidents of its own sites.</p>
        </Card>
        <Card title="5 · Subscription (same as FireGuard)">
          <Chain>{[
            <Step icon={Users} key="a" sub="public page" title="Sign up" />,
            <Step icon={CheckCircle2} key="b" sub="90 days" title="Free trial" tone="info" />,
            <Step icon={CreditCard} key="c" sub="UPI / bank / card" title="Invoice & pay" tone="warn" />,
            <Step icon={Shield} key="d" sub="limits by plan" title="Active" tone="ok" />,
            <Step icon={ShieldAlert} key="e" sub="15 days" title="Grace" tone="warn" />,
            <Step icon={ShieldAlert} key="f" sub="no new setup" title="Expired" tone="bad" />,
          ]}</Chain>
          <p className="mt-2 text-xs text-slate-500">Expired never blocks SOS, check-in, scanning or reading reports, and never deletes data.</p>
        </Card>
        <Card title="6 · Offline">
          <Chain>{[
            <Step icon={Wifi} key="a" sub="basement / site" title="No internet" tone="warn" />,
            <Step icon={Smartphone} key="b" sub="encrypted on phone" title="Saved locally" tone="info" />,
            <Step icon={CloudUpload} key="c" sub="automatic retry" title="Uploads later" tone="info" />,
            <Step icon={CheckCircle2} key="d" sub="marked 'offline'" title="In reports" tone="ok" />,
          ]}</Chain>
        </Card>
      </div>
    </div>
  )
}

/* ---------------- Component gallery ---------------- */
export function KitPage() {
  const [on, setOn] = useState(true)
  const [tab, setTab] = useState<'a' | 'b'>('a')
  const group = <T extends string>(rec: Record<T, { label: string; tone: Tone }>) => (
    <div className="flex flex-wrap gap-2">{(Object.keys(rec) as T[]).map((k) => <StatusBadge key={k} tone={rec[k].tone}>{rec[k].label}</StatusBadge>)}</div>
  )
  return (
    <div className="space-y-4">
      <div><h1 className="h-page">Components & rules</h1><p className="text-sm text-slate-500">The building blocks every screen is made from. Colour always means status — never decoration.</p></div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Brand colours">
          <div className="flex flex-wrap gap-3">
            {[['Navy', '#16233F', 'brand, headers'], ['Amber', '#F5A623', 'main action (Scan)'], ['Page', '#F4F6FA', 'background'], ['Line', '#E3E8EF', 'borders']].map(([n, c, u]) => (
              <div className="w-28" key={n}><div className="h-14 rounded-xl border border-line" style={{ background: c }} /><div className="mt-1 text-xs font-bold">{n} <span className="font-mono font-medium text-slate-400">{c}</span></div><div className="text-[11px] text-slate-500">{u}</div></div>
            ))}
          </div>
        </Card>
        <Card title="Status colours (meaning only)">
          <div className="grid grid-cols-2 gap-2 text-sm">
            {([['ok', 'Verified / completed / on duty'], ['warn', 'Late / weak GPS / partial'], ['bad', 'Missed / SOS / failed'], ['info', 'In progress / offline queue'], ['review', 'Needs supervisor review'], ['idle', 'Scheduled / inactive']] as Array<[Tone, string]>).map(([t, l]) => (
              <div className="flex items-center gap-2" key={t}><StatusDot tone={t} /> {l}</div>
            ))}
          </div>
        </Card>
      </div>
      <Card title="Status sets">
        <div className="space-y-3">
          <div><div className="label mb-1.5">Patrol</div>{group(PATROL_STATUS)}</div>
          <div><div className="label mb-1.5">Duty</div>{group(DUTY_STATUS)}</div>
          <div><div className="label mb-1.5">Incident</div>{group(INCIDENT_STATUS)}</div>
          <div><div className="label mb-1.5">SOS</div>{group(SOS_STATUS)}</div>
          <div><div className="label mb-1.5">Subscription</div>{group(SUBSCRIPTION)}</div>
        </div>
      </Card>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Buttons">
          <div className="flex flex-wrap gap-2"><Button kind="primary">Primary</Button><Button kind="accent">Scan</Button><Button kind="ghost">Ghost</Button><Button kind="success">Approve</Button><Button kind="danger">Reject</Button><Button kind="subtle">Subtle</Button></div>
          <div className="mt-3"><Button full icon={QrCode} kind="accent" size="xl">Guard size (64 px)</Button></div>
        </Card>
        <Card title="Verification chips">
          <div className="grid grid-cols-2 gap-2">
            <VerifyChip detail="KT2-04" icon={QrCode} label="QR valid" tone="ok" />
            <VerifyChip detail="6 m · ±8 m" icon={MapPin} label="GPS" tone="ok" />
            <VerifyChip detail="±85 m" icon={MapPin} label="Weak GPS" tone="warn" />
            <VerifyChip detail="64 m" icon={MapPin} label="Too far" tone="bad" />
            <VerifyChip detail="86%" icon={ScanFace} label="Face" tone="ok" />
            <VerifyChip detail="Flagged" icon={ShieldAlert} label="Review" tone="review" />
          </div>
        </Card>
        <Card title="Connectivity strip + controls">
          <div className="-mx-4 space-y-2"><ConnStrip gps={8} online pending={0} /><ConnStrip gps={45} online={false} pending={4} /><ConnStrip gps={null} online={false} pending={12} /></div>
          <div className="mt-3 flex items-center gap-3"><Toggle on={on} onChange={setOn} /><Tabs onChange={setTab} options={[{ value: 'a', label: 'Now', count: 3 }, { value: 'b', label: 'Today' }]} value={tab} /><Avatar name="Ramesh Kumar" /></div>
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-4">
        <KpiTile icon={Users} label="On duty" sub="of 41" tone="ok" value="28" />
        <KpiTile icon={Siren} label="SOS" sub="active" tone="bad" value="1" />
        <Card title="Progress"><div className="flex items-center gap-4"><ProgressRing tone="info" value={38} /><div className="flex-1 space-y-2"><ProgressBar value={90} /><ProgressBar tone="warn" value={60} /><ProgressBar tone="bad" value={20} /></div></div></Card>
        <Card title="SOS (hold 3 s)"><div className="flex justify-center"><SosButton hint="Hold to test" size={84} /></div></Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card pad={false} title="Rows"><PatrolRow done={3} guard="Ramesh Kumar" route="Night Round A" site="Unit 2" status="in_progress" total={8} window="22:00–22:45" /><AlertRow kind="Suspicious" site="Unit 2" text="Fast scan + 64 m from Rear Gate" time="21:31" tone="review" /></Card>
        <Card title="Checkpoint stepper"><CheckpointStep n={3} name="Boiler House" status="done" time="22:15" critical /><CheckpointStep n={4} name="DG Set Room" status="next" /><CheckpointStep indoor last n={5} name="Basement Electrical" status="pending" /></Card>
        <Card title="QR label (printable)"><div className="flex justify-center"><QrLabel code="KT2-04" name="DG Set Room" site="Kota Textiles — Unit 2" token="JGP1.KT2-04.demo" /></div></Card>
      </div>
      <div className="grid gap-3 lg:grid-cols-3">
        <Banner icon={CloudUpload} title="4 records waiting to upload" tone="info">Saved on the phone.</Banner>
        <Banner icon={ShieldAlert} title="Trial ends in 3 days" tone="warn">Choose a plan to keep adding guards.</Banner>
        <Banner icon={Siren} title="SOS not acknowledged" tone="bad">Escalated to agency admin.</Banner>
      </div>
    </div>
  )
}
