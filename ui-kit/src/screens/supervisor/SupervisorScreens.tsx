import type { ReactNode } from 'react'
import { Check, ChevronRight, MapPin, Phone, ScanFace, ShieldAlert, Siren, Users, X } from 'lucide-react'
import { ALERTS, GUARDS, SITES, SUSPICIOUS } from '../../data/mock'
import { DUTY_STATUS, REASON } from '../../lib/status'
import { Avatar, Button, StatusBadge, cx } from '../../components/ui/basic'
import { StatusBar } from '../../components/ui/mobile'
import { AlertRow } from '../../components/ui/rows'
import { MapView, type MapPin as Pin } from '../../components/ui/MapView'

const S1 = SITES[3]!
const SOS_PINS: Pin[] = [{ lat: 26.6424, lng: 75.9507, label: 'Kailash Saini — SOS', tone: 'bad', radius: 7 }]

function Head({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="bg-navy px-5 pb-4 text-white">
      <StatusBar light />
      <div className="text-lg font-extrabold">{title}</div>
      <div className="text-xs text-white/70">{sub}</div>
    </div>
  )
}

/* S1 · Supervisor home: what needs action now + guards on duty. */
export function SupHome() {
  return (
    <div className="flex h-full flex-col bg-page">
      <Head sub="Naresh Choudhary · 4 sites" title="Supervisor" />
      <div className="-mt-3 grid grid-cols-3 gap-2 px-4">
        {[['On duty', '5/8', 'text-ok'], ['Late / absent', '2', 'text-warn'], ['Flags', '3', 'text-review']].map(([k, v, c]) => (
          <div className="card px-2 py-2.5 text-center" key={k}><div className={cx('text-xl font-extrabold', c)}>{v}</div><div className="text-[10.5px] font-semibold text-slate-500">{k}</div></div>
        ))}
      </div>
      <div className="mt-3 flex-1 overflow-auto px-4 pb-4">
        <div className="label mb-1.5 px-1">Needs action</div>
        <div className="card overflow-hidden">
          {ALERTS.slice(0, 3).map((a) => <AlertRow key={a.id} {...a} action={<ChevronRight className="mt-2 text-slate-400" size={16} />} />)}
        </div>
        <div className="label mb-1.5 mt-4 px-1">Guards</div>
        <div className="card overflow-hidden">
          {GUARDS.slice(0, 6).map((g) => (
            <div className="flex items-center gap-3 border-b border-line px-3 py-2.5 last:border-0" key={g.id}>
              <Avatar name={g.name} size={32} tone={DUTY_STATUS[g.duty].tone} />
              <div className="min-w-0 flex-1"><div className="truncate text-sm font-bold">{g.name}</div><div className="truncate text-[11px] text-slate-500">{g.lastScan ?? g.site}</div></div>
              <StatusBadge size="sm" tone={DUTY_STATUS[g.duty].tone}>{DUTY_STATUS[g.duty].label}</StatusBadge>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* S2 · Incoming SOS: full screen, alarm sound, map, call, acknowledge. */
export function SupSos() {
  return (
    <div className="flex h-full flex-col bg-page">
      <div className="bg-bad px-5 pb-4 text-white">
        <StatusBar light />
        <div className="flex items-center gap-2 text-xl font-extrabold"><Siren className="animate-pulse" size={26} /> SOS — Kailash Saini</div>
        <div className="text-xs text-white/85">Sunrise Solar Plant · 02:13 · ±7 m · 40 s ago</div>
      </div>
      <div className="p-4"><MapView center={[S1.lat, S1.lng]} fence={S1.radius} height={230} pins={SOS_PINS} zoom={16} /></div>
      <div className="mt-auto space-y-2 p-4">
        <Button full icon={Check} kind="danger" size="xl">Acknowledge — I am handling it</Button>
        <div className="grid grid-cols-2 gap-2">
          <Button full icon={Phone} kind="ghost" size="lg">Call guard</Button>
          <Button full icon={Users} kind="ghost" size="lg">Call nearby guard</Button>
        </div>
        <p className="text-center text-[11px] text-slate-500">Not acknowledged in 2 min → escalates to agency admin (then client if enabled).</p>
      </div>
    </div>
  )
}

/* S3 · Review a suspicious scan: reasons, evidence, decision with note (audited). */
export function SupReview() {
  const s = SUSPICIOUS[0]!
  return (
    <div className="flex h-full flex-col bg-page">
      <Head sub={`${s.site} · ${s.time}`} title="Review flag SA-91" />
      <div className="flex-1 space-y-3 overflow-auto p-4">
        <div className="card p-4">
          <div className="flex items-center gap-3"><Avatar name={s.guard} tone="review" /><div><div className="font-bold">{s.guard}</div><div className="text-xs text-slate-500">Night Round A · Rear Gate</div></div></div>
          <div className="mt-3 flex flex-wrap gap-1.5">{s.codes.map((c) => <StatusBadge key={c} size="sm" tone="review">{c}</StatusBadge>)}</div>
          <ul className="mt-3 space-y-1.5 text-sm text-slate-700">
            {s.codes.map((c) => <li className="flex gap-2" key={c}><ShieldAlert className="mt-0.5 shrink-0 text-review" size={15} /> {REASON[c]}</li>)}
          </ul>
          <div className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">{s.detail}</div>
        </div>
        <div className="card p-4 text-xs text-slate-600">
          <div className="label mb-2">Evidence</div>
          <div className="grid grid-cols-2 gap-2">
            <span>GPS accuracy <b className="text-navy">±{s.gpsAcc} m</b></span>
            <span>Distance <b className="text-navy">{s.distance} m</b></span>
            <span>Device <b className="text-navy">Redmi 12C (bound)</b></span>
            <span>Mock location <b className="text-ok">not detected</b></span>
          </div>
        </div>
        <textarea className="input h-20 py-2" placeholder="Decision note (required, saved in audit log)" />
      </div>
      <div className="grid grid-cols-2 gap-2 p-4">
        <Button full icon={X} kind="danger" size="lg">Not valid</Button>
        <Button full icon={Check} kind="success" size="lg">Accept scan</Button>
      </div>
    </div>
  )
}

/* S4 · Manual verification when face check fails (supervisor fallback). */
export function SupManual() {
  return (
    <div className="flex h-full flex-col bg-page">
      <Head sub="Green Valley Society · 20:31" title="Check-in approval" />
      <div className="flex-1 space-y-3 overflow-auto p-4">
        <div className="card p-4">
          <div className="flex items-center gap-3"><Avatar name="Mohd. Irfan" tone="warn" /><div><div className="font-bold">Mohd. Irfan</div><div className="text-xs text-slate-500">SF-1103 · Night 20:00–08:00</div></div></div>
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-warn-soft px-3 py-2 text-xs font-bold text-warn"><ScanFace size={15} /> Face match failed 3× (best 58%) · bandage on face</div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="grid h-28 place-items-center rounded-xl bg-slate-200 text-[11px] font-semibold text-slate-500">Enrolled photo</div>
            <div className="grid h-28 place-items-center rounded-xl bg-slate-300 text-[11px] font-semibold text-slate-600">Live capture now</div>
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-slate-600"><MapPin size={13} /> At site · 12 m from gate · ±6 m</div>
        </div>
        <select className="input"><option>Reason: injury / bandage</option><option>Poor light</option><option>Phone camera fault</option><option>Other</option></select>
        <p className="text-[11px] text-slate-500">Approval is recorded as "Manual — supervisor" with your name, reason and time. It never counts as face-verified.</p>
      </div>
      <div className="grid grid-cols-2 gap-2 p-4">
        <Button full kind="ghost" size="lg">Call guard</Button>
        <Button full icon={Check} kind="primary" size="lg">Approve</Button>
      </div>
    </div>
  )
}

export const SUP_SCREENS: Array<{ title: string; note: string; node: ReactNode }> = [
  { title: 'S1 · Supervisor home', note: 'What needs action now, then every guard with duty status.', node: <SupHome /> },
  { title: 'S2 · Incoming SOS', note: 'Full-screen alarm, map with accuracy, acknowledge, call. Escalates if ignored.', node: <SupSos /> },
  { title: 'S3 · Review a flag', note: 'Reason codes + evidence; decision needs a note (audit trail). No auto-accusation.', node: <SupReview /> },
  { title: 'S4 · Manual check-in', note: 'Fallback when face fails: side-by-side photos, reason, recorded as manual.', node: <SupManual /> },
]
