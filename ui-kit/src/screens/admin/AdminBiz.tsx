import {
  CalendarDays, CheckCircle2, CreditCard, Download, ExternalLink, FileSpreadsheet, FileText, Image, Mail, Palette, Receipt, ShieldAlert,
  Smartphone, Timer,
} from 'lucide-react'
import { ATT_DAYS, ATT_ROWS, INCIDENTS, SUSPICIOUS } from '../../data/mock'
import { INCIDENT_STATUS, REASON, type IncidentStatus } from '../../lib/status'
import { Avatar, Banner, Button, Card, Field, ProgressBar, StatusBadge, Toggle, cx } from '../../components/ui/basic'
import { DataTable, Timeline } from '../../components/ui/rows'
import { PageHead } from '../../components/ui/AppShell'

const MARK: Record<string, [string, string]> = {
  P: ['P', 'bg-ok-soft text-ok'], L: ['L', 'bg-warn-soft text-warn'], A: ['A', 'bg-bad-soft text-bad'], W: ['WO', 'bg-slate-100 text-slate-400'], V: ['LV', 'bg-info-soft text-info'], H: ['½', 'bg-warn-soft text-warn'],
}

/* A6 · Attendance (monthly) + payroll export */
export function AdminAttendance() {
  return (
    <>
      <PageHead actions={<><Button icon={FileSpreadsheet} kind="ghost" size="sm">Excel for payroll</Button><Button icon={FileText} kind="ghost" size="sm">PDF</Button></>} sub="December 2026 · Kota Textiles — Unit 2 · face + GPS verified" title="Attendance" />
      <Card pad={false}>
        <div className="overflow-auto">
          <table className="w-full text-xs">
            <thead><tr className="border-b border-line"><th className="label px-4 py-2 text-left">Guard</th>{ATT_DAYS.map((d) => <th className="label w-9 px-0.5 text-center" key={d}>{d}</th>)}<th className="label px-3 text-right">Present</th><th className="label px-3 text-right">Late</th><th className="label px-4 text-right">OT h</th></tr></thead>
            <tbody>
              {ATT_ROWS.map((r) => (
                <tr className="border-b border-line last:border-0" key={r.name}>
                  <td className="whitespace-nowrap px-4 py-2 font-semibold text-navy">{r.name}</td>
                  {r.marks.map((m, i) => <td className="px-0.5 py-1.5 text-center" key={i}><span className={cx('inline-grid h-7 w-8 place-items-center rounded-md font-bold', MARK[m]?.[1])}>{MARK[m]?.[0]}</span></td>)}
                  <td className="px-3 text-right font-bold tabular-nums">{r.marks.filter((m) => m === 'P' || m === 'L').length}</td>
                  <td className="px-3 text-right tabular-nums text-warn">{r.marks.filter((m) => m === 'L').length}</td>
                  <td className="px-4 text-right tabular-nums">{(r.name.length % 5) + 1}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap gap-3 border-t border-line px-4 py-2.5 text-[11px] text-slate-500">
          {Object.entries(MARK).map(([k, [l, c]]) => <span className="flex items-center gap-1.5" key={k}><span className={cx('rounded px-1.5 font-bold', c)}>{l}</span>{{ P: 'Present', L: 'Late', A: 'Absent', W: 'Weekly off', V: 'Leave', H: 'Half day' }[k]}</span>)}
          <span className="ml-auto">Excel columns match EdgeFolio payroll import</span>
        </div>
      </Card>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Correction requests">
          {[['Suresh Meena', '4 Dec · marked absent, was on duty at Unit 1 (replacement)'], ['Pooja Sharma', '3 Dec · late 12 min — hospital gate closed']].map(([n, t]) => (
            <div className="flex items-center gap-3 border-b border-line py-2.5 last:border-0" key={n}><Avatar name={n} size={30} /><div className="flex-1 text-sm"><b>{n}</b><div className="text-xs text-slate-500">{t}</div></div><Button kind="ghost" size="sm">Reject</Button><Button kind="primary" size="sm">Approve</Button></div>
          ))}
        </Card>
        <Card title="Rules"><div className="grid grid-cols-2 gap-3"><Field label="Late after"><input className="input" defaultValue="10 min" /></Field><Field label="Early leave before"><input className="input" defaultValue="15 min" /></Field><Field label="Overtime after"><input className="input" defaultValue="8 h 30 min" /></Field><Field label="Weekly off"><input className="input" defaultValue="By roster" /></Field></div></Card>
      </div>
    </>
  )
}

/* A7 · Incidents: lifecycle board + detail */
export function AdminIncidents() {
  const cols: IncidentStatus[] = ['open', 'acknowledged', 'investigating', 'resolved', 'closed']
  const inc = INCIDENTS[0]!
  return (
    <>
      <PageHead sub="Open → Acknowledged → Under investigation → Resolved → Closed" title="Incidents" />
      <div className="grid gap-3 lg:grid-cols-5">
        {cols.map((c) => (
          <div className="rounded-2xl bg-slate-100 p-2" key={c}>
            <div className="mb-2 flex items-center justify-between px-1"><StatusBadge size="sm" tone={INCIDENT_STATUS[c].tone}>{INCIDENT_STATUS[c].label}</StatusBadge><span className="text-xs font-bold text-slate-400">{INCIDENTS.filter((i) => i.status === c).length}</span></div>
            {INCIDENTS.filter((i) => i.status === c).map((i) => (
              <div className="card mb-2 p-3" key={i.id}>
                <div className="flex items-center justify-between"><span className="font-mono text-[10px] font-bold text-slate-400">{i.id}</span><StatusBadge size="sm" tone={i.severity === 'critical' || i.severity === 'high' ? 'bad' : i.severity === 'medium' ? 'warn' : 'idle'}>{i.severity}</StatusBadge></div>
                <div className="mt-1 text-sm font-bold leading-snug">{i.title}</div>
                <div className="mt-1 text-[11px] text-slate-500">{i.site} · {i.guard} · {i.time}</div>
                {i.photos ? <div className="mt-1.5 flex items-center gap-1 text-[11px] text-slate-500"><Image size={12} /> {i.photos} photos</div> : null}
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1fr]">
        <Card title={`${inc.id} · ${inc.title}`}>
          <div className="mb-3 grid grid-cols-3 gap-2">{[1, 2].map((p) => <div className="grid h-24 place-items-center rounded-xl bg-slate-200 text-xs text-slate-500" key={p}>Photo {p}</div>)}<div className="grid h-24 place-items-center rounded-xl bg-slate-100 text-xs text-slate-500">Voice 0:12</div></div>
          <div className="grid grid-cols-2 gap-3"><Field label="Assign to"><select className="input"><option>Supervisor Naresh</option></select></Field><Field label="Severity"><select className="input"><option>Medium</option></select></Field></div>
          <Field label="Corrective action"><textarea className="input mt-0 h-20 py-2" defaultValue="Lock replaced with heavy-duty padlock; maintenance informed." /></Field>
          <div className="mt-3 flex gap-2"><Button kind="ghost">Acknowledge</Button><Button kind="primary">Mark resolved</Button></div>
        </Card>
        <Card title="History"><Timeline items={[{ title: 'Reported', time: '22:11', by: 'Suresh Meena · Rear Gate · ±9 m', tone: 'bad' }, { title: 'Acknowledged', time: '22:14', by: 'Supervisor Naresh', tone: 'warn' }, { title: 'Under investigation', time: '22:20', by: 'Naresh', tone: 'info', note: 'Lock latch broken, not forced.' }, { title: 'Client notified', time: '22:21', by: 'Auto · Kota Textiles security head', tone: 'idle' }]} /></Card>
      </div>
    </>
  )
}

/* A8 · Suspicious activity review */
export function AdminFlags() {
  return (
    <>
      <PageHead sub="Signals, not verdicts: a supervisor decides each one with a note" title="Suspicious activity" />
      <Card pad={false}>
        <DataTable
          cols={[{ key: 'id', label: 'ID', w: '70px' }, { key: 'who', label: 'Guard · site' }, { key: 'why', label: 'Reasons' }, { key: 'gps', label: 'GPS', align: 'right' }, { key: 'act', label: '', align: 'right' }]}
          rows={SUSPICIOUS.map((s) => ({
            id: <span className="font-mono text-xs font-bold">{s.id}</span>,
            who: <span><b className="block">{s.guard}</b><span className="text-xs text-slate-500">{s.site} · {s.time}</span></span>,
            why: <span className="block max-w-md"><span className="flex flex-wrap gap-1">{s.codes.map((c) => <StatusBadge key={c} size="sm" tone="review">{c}</StatusBadge>)}</span><span className="mt-1 block text-xs text-slate-500">{s.codes.map((c) => REASON[c]).join(' · ')}</span></span>,
            gps: <span className="text-xs">±{s.gpsAcc} m<br />{s.distance} m away</span>,
            act: <span className="flex justify-end gap-1"><Button kind="ghost" size="sm">Not valid</Button><Button kind="success" size="sm">Accept</Button></span>,
          }))}
        />
      </Card>
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {[['Mock location apps', 'Blocked, scan refused', ShieldAlert], ['Device binding', 'One phone per guard; change needs admin', Smartphone], ['Phone clock check', 'Server time used; > 2 min difference flagged', Timer]].map(([t, s, I]) => {
          const Icon = I as typeof ShieldAlert
          return <Card key={t as string}><div className="flex items-center gap-3"><Icon className="text-navy" size={20} /><div><b className="text-sm">{t as string}</b><div className="text-xs text-slate-500">{s as string}</div></div><span className="ml-auto"><Toggle on /></span></div></Card>
        })}
      </div>
    </>
  )
}

/* A9 · Reports */
export function AdminReports() {
  const reports = ['Daily attendance', 'Monthly attendance', 'Guard duty hours & overtime', 'Site-wise patrol', 'Guard-wise patrol', 'Checkpoint-wise', 'Missed checkpoints', 'Missed patrols', 'Incidents', 'SOS history', 'Suspicious activity', 'GPS verification', 'Supervisor performance', 'Client compliance', 'Duty handover']
  return (
    <>
      <PageHead sub="PDF · Excel · CSV · scheduled email to clients" title="Reports" />
      <div className="grid gap-4 xl:grid-cols-[320px_1fr]">
        <Card pad={false}>
          {reports.map((r, i) => (
            <button className={cx('flex w-full items-center gap-2.5 border-b border-line px-4 py-2.5 text-left text-sm last:border-0', i === 3 ? 'bg-navy-50 font-bold' : 'hover:bg-slate-50')} key={r} type="button"><FileText className="text-slate-400" size={15} /> {r}</button>
          ))}
        </Card>
        <div className="space-y-4">
          <Card title="Site-wise patrol report">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Field label="Site"><select className="input"><option>Kota Textiles — Unit 2</option></select></Field>
              <Field label="From"><input className="input" defaultValue="01-12-2026" /></Field>
              <Field label="To"><input className="input" defaultValue="12-12-2026" /></Field>
              <Field label="Include"><select className="input"><option>Verified + exceptions</option></select></Field>
            </div>
            <div className="mt-3 flex gap-2"><Button icon={FileText} kind="primary" size="sm">PDF</Button><Button icon={FileSpreadsheet} kind="ghost" size="sm">Excel</Button><Button icon={Download} kind="ghost" size="sm">CSV</Button><Button icon={Mail} kind="ghost" size="sm">Email every Monday</Button></div>
          </Card>
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between bg-navy px-6 py-4 text-white"><div><div className="text-xs text-white/60">Shield Force Security Services</div><div className="text-lg font-extrabold">Site Patrol Report · Kota Textiles — Unit 2</div></div><div className="text-right text-xs text-white/70">1–12 Dec 2026<br />Generated 12 Dec 22:40</div></div>
            <div className="grid grid-cols-4 gap-4 border-b border-line px-6 py-4 text-center">{[['Rounds scheduled', '276'], ['Completed', '262'], ['Missed', '6'], ['Compliance', '96%']].map(([k, v]) => <div key={k}><div className="text-2xl font-extrabold">{v}</div><div className="text-xs text-slate-500">{k}</div></div>)}</div>
            <DataTable
              cols={[{ key: 'd', label: 'Date' }, { key: 'r', label: 'Rounds' }, { key: 'v', label: 'Verified scans', align: 'right' }, { key: 'e', label: 'Exceptions', align: 'right' }, { key: 'o', label: 'Offline-synced', align: 'right' }]}
              rows={[['12 Dec', '8 / 10 (2 in progress)', '29', '1 review', '4'], ['11 Dec', '23 / 23', '184', '0', '0'], ['10 Dec', '22 / 23', '176', '1 missed', '12']].map(([d, r, v, e, o]) => ({ d, r, v, e, o }))}
            />
            <div className="border-t border-line px-6 py-2.5 text-[10.5px] text-slate-500">Verified = QR + GPS inside radius (+ face where required). Exceptions and offline-synced records are listed separately. Jenix Guard Patrol · IOTSoft.in</div>
          </div>
        </div>
      </div>
    </>
  )
}

/* A10 · Subscription & billing — data from the iotsoft.in billing platform (same as FireGuard) */
export function AdminSubscription() {
  return (
    <>
      <PageHead sub="Billed by IOTSoft.in · licence follows your plan" title="Subscription" />
      <div className="grid gap-4 xl:grid-cols-[1.1fr_1fr]">
        <Card title="Your plan">
          <div className="flex items-start justify-between">
            <div><div className="text-2xl font-extrabold">Standard</div><div className="text-sm text-slate-500">Per guard per month · billed yearly</div></div>
            <StatusBadge tone="ok">Active</StatusBadge>
          </div>
          <div className="mt-4 space-y-3">
            {[['Active guards', 41, 60], ['Sites', 4, 10], ['Admins / supervisors', 3, 5], ['Checkpoints', 44, 200]].map(([k, u, m]) => (
              <div key={k as string}><div className="mb-1 flex justify-between text-sm"><span className="font-semibold">{k as string}</span><span className="tabular-nums text-slate-500">{u as number} / {m as number}</span></div><ProgressBar tone={(u as number) / (m as number) > 0.9 ? 'warn' : 'info'} value={((u as number) / (m as number)) * 100} /></div>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-sm"><span><CalendarDays className="mr-1.5 inline text-slate-400" size={15} />Renews <b>31 Jan 2027</b></span><Button kind="ghost" size="sm">Request more guards</Button></div>
        </Card>
        <Card title="Invoices">
          <DataTable
            cols={[{ key: 'n', label: 'Invoice' }, { key: 'p', label: 'Period' }, { key: 'a', label: 'Amount', align: 'right' }, { key: 's', label: 'Status' }, { key: 'x', label: '', align: 'right' }]}
            rows={[
              { n: 'IOT/26-27/0412', p: 'Feb 2027 – Jan 2028', a: '₹ — (GST incl.)', s: <StatusBadge size="sm" tone="warn">Due 31 Jan</StatusBadge>, x: <Button icon={CreditCard} kind="accent" size="sm">Pay</Button> },
              { n: 'IOT/25-26/0188', p: 'Feb 2026 – Jan 2027', a: '₹ —', s: <StatusBadge size="sm" tone="ok">Paid · UPI</StatusBadge>, x: <Button icon={Receipt} kind="ghost" size="sm" /> },
              { n: 'IOT/25-26/0201', p: 'Add 10 guards', a: '₹ —', s: <StatusBadge size="sm" tone="review">Proof sent</StatusBadge>, x: <Button icon={Receipt} kind="ghost" size="sm" /> },
            ]}
          />
          <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500"><ExternalLink size={12} /> Pay opens iotsoft.in/pay — UPI, bank transfer with UTR, or card / net banking (Razorpay). GST invoice is emailed.</p>
        </Card>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <Banner icon={Timer} title="Trial: 9 days left (shown during trial)" tone="info">All features on, up to 10 guards. Choose a plan any time — your data stays.</Banner>
        <Banner icon={ShieldAlert} title="Expired 3 days ago (shown after grace)" tone="bad">Adding guards, sites and new rounds is paused. SOS, check-in, scanning and your reports keep working. Nothing is deleted.</Banner>
      </div>
    </>
  )
}

/* A11 · Settings: branding + security policies */
export function AdminSettings() {
  return (
    <>
      <PageHead actions={<Button icon={CheckCircle2} kind="accent" size="sm">Save</Button>} title="Settings" />
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Branding">
          <div className="flex items-center gap-4"><div className="grid h-16 w-16 place-items-center rounded-2xl border-2 border-dashed border-slate-300 text-xs text-slate-400">Logo</div><div className="flex-1 space-y-2"><input className="input" defaultValue="Shield Force Security Services" /><input className="input" defaultValue="Jaipur · 0141-4000000 · ops@shieldforce.in" /></div></div>
          <div className="mt-3 flex items-center gap-2 text-sm"><Palette className="text-slate-400" size={16} /> Report header colour <span className="h-6 w-6 rounded-md bg-navy" /><span className="h-6 w-6 rounded-md bg-[#0F766E]" /><span className="h-6 w-6 rounded-md bg-[#7F1D1D]" /></div>
          <p className="mt-2 text-xs text-slate-500">White-label (your name on the app icon and login) is an Enterprise option.</p>
        </Card>
        <Card title="Security policy">
          <div className="grid grid-cols-2 gap-3">
            <Field hint="Higher = stricter" label="Face match threshold"><input className="input" defaultValue="80 %" /></Field>
            <Field label="Random face check"><input className="input" defaultValue="1 in 4 rounds" /></Field>
            <Field hint="Then guard must come online once" label="Offline login allowed for"><input className="input" defaultValue="72 hours" /></Field>
            <Field label="SOS escalation after"><input className="input" defaultValue="2 min → admin, 5 min → client" /></Field>
            <Field hint="Copied to new sites; each site can change them (Sites & map)" label="Default emergency numbers"><input className="input" defaultValue="Police 100 · Fire 101 · Ambulance 108" /></Field>
            <Field hint="When an SOS is not acknowledged" label="Backup alert channel"><input className="input" defaultValue="WhatsApp to supervisor + agency admin" /></Field>
          </div>
          <div className="mt-3 space-y-2">
            {['Bind each guard to one phone', 'Live tracking during duty (off by default)', 'Notify client on SOS', 'Keep raw face photos (off = templates only)'].map((t, i) => <div className="flex items-center justify-between" key={t}><span className="text-sm">{t}</span><Toggle on={i === 0 || i === 2} /></div>)}
          </div>
        </Card>
      </div>
    </>
  )
}
