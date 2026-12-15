import { useMemo, useState, type ReactNode } from 'react'
import { AlarmClock, ArrowRight, BarChart3, Bell, BluetoothConnected, Building2, CalendarCheck, Camera, CheckCircle2, ChevronDown, ClipboardList, CloudOff, Eye, Factory, FileText, Fingerprint, Home, Hospital, Landmark, Languages, LayoutDashboard, Mail, MapPin, MapPinned, MessageCircle, Nfc, Phone, Play, QrCode, Route, ScanFace, ShieldAlert, ShieldCheck, ShoppingBag, Siren, Smartphone, Sun, Users, Warehouse, XCircle } from 'lucide-react'
import { makeT, type Lang } from '@jgp/shared'
import { AppShell, PhoneFrame, cx, type NavItem } from '@jgp/ui'
import { GUARD_SCREENS, type GuardScreen } from '../../ui-kit/src/screens/guard/GuardScreens'
import { SUP_SCREENS } from '../../ui-kit/src/screens/supervisor/SupervisorScreens'
import { AdminCheckpoints, AdminDashboard, AdminGuards, AdminPatrolSummary, AdminRoutes, AdminSite } from '../../ui-kit/src/screens/admin/AdminOps'
import { AdminAttendance, AdminFlags, AdminIncidents, AdminReports } from '../../ui-kit/src/screens/admin/AdminBiz'
import { ClientDashboard } from '../../ui-kit/src/screens/other/ClientAndSuper'

const PHONE = '+91 72402 26566'
const WA = 'https://wa.me/917240226566'
const EMAIL = 'iotsoft.in@gmail.com'
const LOGIN = 'https://guardpatrol.iotsoft.in/app/'
const trialLink = '/app/signup'
const waTrialLink = `${WA}?text=${encodeURIComponent('Hello, I want the 3-month free trial of Jenix Guard Patrol for my security agency.')}`
const demoLink = `${WA}?text=${encodeURIComponent('Hello, please give me a demo of Jenix Guard Patrol.')}`

const NAV = [['Why', 'disputes'], ['Features', 'features'], ['Live demo', 'demo'], ['How it works', 'how'], ['Industries', 'industries'], ['Pricing', 'pricing'], ['FAQ', 'faq']] as const

function Logo({ light }: { light?: boolean }) {
  return (
    <a className="flex items-center gap-2.5" href="#top">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-navy"><ShieldCheck className="text-amber" size={20} /></span>
      <span className={cx('text-[15px] font-extrabold leading-tight', light ? 'text-white' : 'text-navy')}>Jenix Guard Patrol<span className={cx('block text-[10.5px] font-semibold', light ? 'text-white/60' : 'text-slate-500')}>by IOTSoft</span></span>
    </a>
  )
}

function Header() {
  const [open, setOpen] = useState(false)
  return (
    <header className="sticky top-0 z-50 border-b border-line bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-6 px-5 py-3">
        <Logo />
        <nav className="hidden flex-1 justify-center gap-1 lg:flex">
          {NAV.map(([l, id]) => <a className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-navy" href={`#${id}`} key={id}>{l}</a>)}
        </nav>
        <div className="ml-auto hidden items-center gap-2 sm:flex lg:ml-0">
          <a className="rounded-xl px-3 py-2 text-sm font-bold text-navy hover:bg-slate-100" href={LOGIN}>Login</a>
          <a className="rounded-xl bg-amber px-4 py-2.5 text-sm font-extrabold text-navy shadow-sm hover:brightness-95" href={trialLink}>Start free trial</a>
        </div>
        <button aria-label="Menu" className="ml-auto rounded-lg p-2 lg:hidden sm:ml-0" onClick={() => setOpen(!open)} type="button"><ChevronDown className={cx('transition', open && 'rotate-180')} /></button>
      </div>
      {open ? (
        <nav className="border-t border-line bg-white px-5 py-2 lg:hidden">
          {NAV.map(([l, id]) => <a className="block py-2 text-sm font-semibold text-slate-700" href={`#${id}`} key={id} onClick={() => setOpen(false)}>{l}</a>)}
          <a className="block py-2 text-sm font-bold text-navy" href={LOGIN}>Login</a>
          <a className="my-2 block rounded-xl bg-amber px-4 py-2.5 text-center text-sm font-extrabold text-navy" href={trialLink}>Start free trial</a>
        </nav>
      ) : null}
    </header>
  )
}

function Section({ id, eyebrow, title, sub, children, tone }: { id?: string; eyebrow?: string; title: string; sub?: string; children: ReactNode; tone?: 'soft' | 'dark' }) {
  return (
    <section className={cx('scroll-mt-16 px-5 py-16 sm:py-20', tone === 'soft' && 'bg-slate-50', tone === 'dark' && 'bg-navy text-white')} id={id}>
      <div className="mx-auto max-w-6xl">
        <div className="mx-auto mb-10 max-w-2xl text-center">
          {eyebrow ? <div className={cx('mb-2 text-xs font-extrabold uppercase tracking-widest', tone === 'dark' ? 'text-amber' : 'text-amber-700')}>{eyebrow}</div> : null}
          <h2 className={cx('text-3xl font-extrabold tracking-tight sm:text-4xl', tone === 'dark' ? 'text-white' : 'text-navy')}>{title}</h2>
          {sub ? <p className={cx('mt-3 text-base', tone === 'dark' ? 'text-white/75' : 'text-slate-600')}>{sub}</p> : null}
        </div>
        {children}
      </div>
    </section>
  )
}

function Hero() {
  const t = useMemo(() => makeT('en'), [])
  const home = GUARD_SCREENS.find((s) => s.key === 'home')!
  return (
    <section className="relative overflow-hidden bg-navy px-5 pb-16 pt-12 text-white sm:pt-16" id="top">
      <div className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full bg-amber/10 blur-3xl" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-amber"><ShieldCheck size={14} /> Guard tour & patrol system for security agencies</div>
          <h1 className="text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl">Proof that every round was <span className="text-amber">really done.</span></h1>
          <p className="mt-5 max-w-xl text-lg text-white/80">Face check-in, QR checkpoints you print yourself and GPS radius check — on the ordinary Android phones your guards already have. <b className="text-white">No patrol hardware to buy.</b></p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a className="flex items-center gap-2 rounded-2xl bg-amber px-6 py-3.5 text-base font-extrabold text-navy shadow-lg hover:brightness-95" href={trialLink}>Start 3-month free trial <ArrowRight size={18} /></a>
            <a className="flex items-center gap-2 rounded-2xl border-2 border-white/30 px-6 py-3.5 text-base font-bold text-white hover:bg-white/10" href="#demo"><Play size={18} /> Try the live demo</a>
          </div>
          <div className="mt-7 grid max-w-lg grid-cols-3 gap-3 text-center">
            {[['3 months', 'free, no card'], ['Offline', 'works without internet'], ['हिंदी + English', 'guard app']].map(([a, b]) => (
              <div className="rounded-2xl bg-white/5 px-2 py-3" key={a}><div className="text-sm font-extrabold text-amber">{a}</div><div className="text-[11px] text-white/65">{b}</div></div>
            ))}
          </div>
        </div>
        <div className="flex justify-center lg:justify-end">
          <div className="origin-top scale-[.86] sm:scale-100"><PhoneFrame>{home.render({ t, go: () => undefined })}</PhoneFrame></div>
        </div>
      </div>
    </section>
  )
}

function Problem() {
  const rows: Array<[string, string]> = [
    ['Rounds signed in a register that nobody checks', 'Every checkpoint scanned live with time, GPS and distance'],
    ['A friend punches in for an absent guard', 'Face match with blink check on the guard’s own registered phone'],
    ['QR codes photographed and scanned from home', 'Camera-only scanner + GPS radius: a photo at home fails'],
    ['Guard sleeps, client finds out first', 'Missed and partial rounds raise an alert to the supervisor'],
    ['SOS call lost or ignored at night', 'Full-screen alarm on the supervisor’s phone, escalates in 2 min'],
    ['Month-end attendance typed by hand', 'Attendance, late, overtime ready in Excel for payroll'],
  ]
  return (
    <Section eyebrow="Why agencies switch" id="why" sub="Clients pay for patrols they cannot see. Jenix Guard Patrol turns every duty into evidence you can show them." title="From “trust me” to proof">
      <div className="overflow-hidden rounded-3xl border border-line">
        <div className="grid grid-cols-2 bg-slate-50 text-xs font-extrabold uppercase tracking-wide text-slate-500"><div className="px-5 py-3">Today</div><div className="px-5 py-3 text-ok">With Jenix Guard Patrol</div></div>
        {rows.map(([a, b]) => (
          <div className="grid grid-cols-2 border-t border-line text-sm" key={a}>
            <div className="flex gap-2.5 px-5 py-4 text-slate-600"><XCircle className="mt-0.5 shrink-0 text-bad" size={17} /> {a}</div>
            <div className="flex gap-2.5 bg-ok-soft/40 px-5 py-4 font-semibold text-navy"><CheckCircle2 className="mt-0.5 shrink-0 text-ok" size={17} /> {b}</div>
          </div>
        ))}
      </div>
    </Section>
  )
}

/** The main reason agencies buy: "your guard was sleeping" disputes, settled by evidence all three sides trust. */
function Disputes() {
  const night: Array<[string, string, string, 'ok' | 'warn' | 'bad']> = [
    ['22:02', 'Duty started', 'Face matched 94 % · at the gate, ±6 m', 'ok'],
    ['23:00', 'Round 1 — 8 of 8 checkpoints', 'Every scan with time, GPS and distance', 'ok'],
    ['00:00', 'Round 2 — 8 of 8 checkpoints', 'Random face check passed at Rear Gate', 'ok'],
    ['01:00', 'Round 3 — 6 of 8 checkpoints', 'Store Room and Terrace not scanned → shown as partial', 'warn'],
    ['02:40', 'Incident: rear gate lock open', '2 photos + voice note, supervisor acknowledged 02:43', 'ok'],
    ['06:01', 'Handover to day guard', 'Keys and register handed over, notes saved', 'ok'],
  ]
  const sides: Array<[typeof Users, string, string]> = [
    [Building2, 'The client', 'Sees every round of their own site, live and in monthly reports. No more “was anyone even there last night?”'],
    [ShieldCheck, 'The agency', 'Answers a complaint in one minute with a time-stamped record — not with arguments. Keeps contracts, avoids penalties.'],
    [Users, 'The honest guard', 'Has proof he did his job. A false “he was sleeping” complaint is settled by his own scans, face and GPS.'],
  ]
  return (
    <Section eyebrow="End the arguments" id="disputes" sub="The most common fight in security: the client says the guard was not patrolling, was sleeping or left the site. The agency says he was. Nobody can prove anything. Jenix Guard Patrol records what really happened — the same facts for everyone." title="“Your guard was sleeping.” Now you can check." tone="soft">
      <div className="grid items-start gap-8 lg:grid-cols-[1.1fr_1fr]">
        <div className="rounded-3xl border border-line bg-white p-6 shadow-sm">
          <div className="mb-1 text-xs font-extrabold uppercase tracking-wide text-slate-500">One night at Kota Textiles · sample record</div>
          <div className="mb-4 text-lg font-extrabold text-navy">Suresh Meena · Night shift</div>
          <ol className="relative ml-2 border-l-2 border-slate-200">
            {night.map(([time, title, sub, tone]) => (
              <li className="relative mb-4 pl-6 last:mb-0" key={time}>
                <span className={cx('absolute -left-[9px] top-1 h-4 w-4 rounded-full border-2 border-white', tone === 'ok' ? 'bg-ok' : tone === 'warn' ? 'bg-warn' : 'bg-bad')} />
                <div className="flex items-baseline gap-3"><span className="w-11 shrink-0 font-mono text-xs font-bold text-slate-500">{time}</span><span className="text-sm font-extrabold text-navy">{title}</span></div>
                <div className="ml-14 text-xs text-slate-600">{sub}</div>
              </li>
            ))}
          </ol>
          <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-600">The record cannot be edited by the guard, the supervisor or the agency. A missed checkpoint stays missed; a manual correction is shown as manual, with who made it and why.</p>
        </div>
        <div className="space-y-3">
          <div className="text-lg font-extrabold text-navy">Fair and transparent for all three</div>
          {sides.map(([Icon, who, text]) => (
            <div className="flex gap-4 rounded-2xl border border-line bg-white p-5" key={who}>
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-navy"><Icon className="text-amber" size={22} /></span>
              <div><div className="font-extrabold text-navy">{who}</div><p className="mt-1 text-sm text-slate-600">{text}</p></div>
            </div>
          ))}
          <div className="rounded-2xl bg-navy p-5 text-sm text-white">
            <b className="text-amber">Evidence, not accusation.</b> Weak GPS or a missed scan is shown as what it is and sent for a supervisor’s review with a note — the app never calls a guard a cheat on its own.
          </div>
        </div>
      </div>
    </Section>
  )
}

const FEATURES: Array<[typeof ScanFace, string, string]> = [
  [ScanFace, 'Face check-in with liveness', 'Blink or head-turn check, matched on the phone in about a second. Works offline. No raw photos kept unless you choose.'],
  [QrCode, 'QR checkpoints you print', 'Print an A4 sheet of 8 weather-proof labels from the dashboard. Lost or copied label? Replace it in one click — the old one stops working.'],
  [MapPin, 'GPS radius on every scan', 'Each scan checks the guard was really at the checkpoint, with accuracy shown honestly. Fake-location apps are refused.'],
  [AlarmClock, 'Sleeping guard? The phone wakes him', 'If a round is pending and no checkpoint is scanned, the guard’s phone rings at full volume — even on silent — until he scans or taps “I’m awake”. The supervisor can ring it too.'],
  [Smartphone, 'Phone switched off? You know at once', 'If a guard switches the phone off or it stays unreachable for 10 minutes on duty, the supervisor gets an alert and a WhatsApp message.'],
  [Route, 'Routes & schedules', 'Fixed or any order, every 60 min or set times, random extra rounds. Missed and partial rounds are flagged automatically.'],
  [CloudOff, 'Works without internet', 'Check-in, scans, incidents and SOS calls all work in basements and remote sites. Everything uploads by itself, never twice.'],
  [Siren, 'SOS that is never ignored', 'Hold 3 seconds. Supervisor’s phone rings like an alarm even on silent. No answer in 2 min → agency admin, then client.'],
  [Camera, 'Incident reports', 'One-tap category, up to 3 photos, voice note, severity and location. Open → acknowledged → resolved with full history.'],
  [CalendarCheck, 'Attendance & payroll', 'Shifts, late, early, overtime, half-day, holidays. Month sheet in Excel, ready for payroll.'],
  [Eye, 'Client portal', 'Your client sees live patrols, incidents and reports of their own sites only. Builds trust, wins renewals.'],
  [ShieldAlert, 'Suspicious activity review', 'Weak GPS, wrong QR, impossible travel, new phone — every flag goes to a review queue. Decisions need a note.'],
  [ClipboardList, 'Duty handover', 'Outgoing guard leaves notes and a checklist (keys, register, torch). The next guard reads it on start.'],
  [Languages, 'Hindi + English', 'Big buttons, little text, light and dark mode. Made for guards, not office staff.'],
]

function Features() {
  return (
    <Section eyebrow="Features" id="features" sub="Everything a security agency needs to run patrols, prove them to clients and pay guards correctly." title="One app for guards. One dashboard for you." tone="soft">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(([Icon, title, text]) => (
          <div className="rounded-2xl border border-line bg-white p-5 shadow-sm" key={title}>
            <span className="mb-3 grid h-11 w-11 place-items-center rounded-xl bg-navy"><Icon className="text-amber" size={22} /></span>
            <div className="text-base font-extrabold text-navy">{title}</div>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{text}</p>
          </div>
        ))}
      </div>
    </Section>
  )
}

/* ───────────── Live demo ───────────── */

const GUARD_TOUR: Array<[GuardScreen, string]> = [
  ['login', 'Login'], ['offduty', 'Start duty'], ['face', 'Face check'], ['checkedin', 'Checked in'], ['home', 'Home'], ['round', 'Round'],
  ['scan', 'Scan QR'], ['scan_ok', 'Scan OK'], ['scan_far', 'Too far'], ['scan_wrong', 'Wrong QR'], ['random_face', 'Random face check'],
  ['incident', 'Report incident'], ['incident_sent', 'Incident sent'], ['sos', 'SOS'], ['offline', 'Offline'], ['handover', 'Handover'], ['history', 'My duty'],
]

function GuardDemo() {
  const [lang, setLang] = useState<Lang>('en')
  const [dark, setDark] = useState(false)
  const [screen, setScreen] = useState<GuardScreen>('login')
  const t = useMemo(() => makeT(lang), [lang])
  const current = GUARD_SCREENS.find((s) => s.key === screen)!
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[auto_1fr]">
      <div className="flex justify-center"><PhoneFrame dark={dark}>{current.render({ t, go: setScreen, dark })}</PhoneFrame></div>
      <div className="space-y-4">
        <div className="rounded-2xl border border-line bg-white p-5">
          <div className="text-xs font-extrabold uppercase tracking-wide text-amber-700">Now showing</div>
          <div className="mt-1 text-xl font-extrabold text-navy">{current.title.replace(/^[\d\w]+ · /, '')}</div>
          <p className="mt-1 text-sm text-slate-600">{current.note}</p>
        </div>
        <div className="rounded-2xl border border-line bg-white p-5">
          <div className="mb-3 text-xs font-extrabold uppercase tracking-wide text-slate-500">Tap the phone, or jump to a screen</div>
          <div className="flex flex-wrap gap-1.5">
            {GUARD_TOUR.map(([k, l]) => <button className={cx('rounded-lg px-3 py-1.5 text-xs font-bold', k === screen ? 'bg-navy text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200')} key={k} onClick={() => setScreen(k)} type="button">{l}</button>)}
          </div>
          <div className="mt-4 flex gap-2">
            <button className="flex items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-xs font-bold" onClick={() => setLang(lang === 'en' ? 'hi' : 'en')} type="button"><Languages size={14} /> {lang === 'en' ? 'हिंदी में देखें' : 'View in English'}</button>
            <button className="flex items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-xs font-bold" onClick={() => setDark(!dark)} type="button"><Sun size={14} /> {dark ? 'Light mode' : 'Night mode'}</button>
          </div>
        </div>
        <div className="rounded-2xl bg-amber-50 p-5 text-sm text-slate-700">
          <b className="text-navy">Try this:</b> Login → Start duty → face check → Home. Tap <b>Scan checkpoint</b> and pick a result. Hold the red <b>SOS</b> button for 3 seconds. Grey “Demo” buttons exist only in this demo.
        </div>
      </div>
    </div>
  )
}

function SupervisorDemo() {
  return (
    <div className="flex flex-wrap justify-center gap-x-2 gap-y-6">
      {SUP_SCREENS.map((s) => (
        <div className="flex w-[300px] flex-col items-center" key={s.title}>
          <div className="origin-top scale-[.82] [margin-bottom:-130px]"><PhoneFrame>{s.node}</PhoneFrame></div>
          <div className="mt-2 max-w-[300px] text-center"><div className="text-sm font-extrabold text-navy">{s.title.replace(/^S\d · /, '')}</div><div className="text-xs text-slate-600">{s.note}</div></div>
        </div>
      ))}
    </div>
  )
}

const ADMIN_NAV: NavItem[] = [
  { key: 'dash', label: 'Operations', icon: LayoutDashboard, section: 'Monitor' },
  { key: 'incidents', label: 'Incidents', icon: Siren, badge: 2, section: 'Monitor' },
  { key: 'flags', label: 'Suspicious activity', icon: ShieldAlert, badge: 3, section: 'Monitor' },
  { key: 'site', label: 'Sites & map', icon: MapPinned, section: 'Set up' },
  { key: 'cp', label: 'Checkpoints & QR', icon: QrCode, section: 'Set up' },
  { key: 'routes', label: 'Routes & schedule', icon: Route, section: 'Set up' },
  { key: 'guards', label: 'Guards', icon: Users, section: 'Set up' },
  { key: 'att', label: 'Attendance', icon: CalendarCheck, section: 'Records' },
  { key: 'reports', label: 'Reports', icon: FileText, section: 'Records' },
]

function Browser({ url, children }: { url: string; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-xl">
      <div className="flex items-center gap-2 border-b border-line bg-slate-100 px-4 py-2.5">
        <span className="h-3 w-3 rounded-full bg-bad/70" /><span className="h-3 w-3 rounded-full bg-warn/70" /><span className="h-3 w-3 rounded-full bg-ok/70" />
        <span className="ml-3 flex-1 truncate rounded-lg bg-white px-3 py-1 text-xs text-slate-500">{url}</span>
      </div>
      <div className="h-[720px] overflow-auto"><div className="min-w-[1100px]">{children}</div></div>
    </div>
  )
}

function AdminDemo() {
  const [k, setK] = useState('dash')
  const screens: Record<string, JSX.Element> = {
    dash: <><AdminDashboard /><div className="mt-4"><AdminPatrolSummary /></div></>, incidents: <AdminIncidents />, flags: <AdminFlags />, site: <AdminSite />,
    cp: <AdminCheckpoints />, routes: <AdminRoutes />, guards: <AdminGuards />, att: <AdminAttendance />, reports: <AdminReports />,
  }
  return (
    <>
      <p className="mb-4 text-center text-sm text-slate-600">Click the menu on the left. Supervisors see the same screens, limited to their own sites.</p>
      <Browser url="guardpatrol.iotsoft.in/app">
        <AppShell active={k} alerts={5} brand={{ name: 'Shield Force', sub: 'Security Services' }} nav={ADMIN_NAV} onNav={setK} role="Agency admin" user="Deepak Agarwal">{screens[k]}</AppShell>
      </Browser>
    </>
  )
}

function ClientDemo() {
  const [k, setK] = useState('dash')
  return (
    <>
      <p className="mb-4 text-center text-sm text-slate-600">What your client sees: only their own sites, read-only. Give them a login and stop sending registers by hand.</p>
      <Browser url="guardpatrol.iotsoft.in/app">
        <AppShell active={k} brand={{ name: 'Shield Force', sub: 'Client portal' }} nav={[{ key: 'dash', label: 'My sites', icon: LayoutDashboard }, { key: 'r', label: 'Reports', icon: FileText }]} onNav={setK} role="Client · Kota Textiles" user="R. K. Agarwal">
          {k === 'dash' ? <ClientDashboard /> : <AdminReports />}
        </AppShell>
      </Browser>
    </>
  )
}

const DEMO_TABS = [
  ['guard', 'Guard app', Smartphone], ['supervisor', 'Supervisor app', Bell], ['admin', 'Agency dashboard', LayoutDashboard], ['client', 'Client portal', Building2],
] as const

function Demo() {
  const [tab, setTab] = useState<(typeof DEMO_TABS)[number][0]>('guard')
  return (
    <Section eyebrow="Live demo" id="demo" sub="These are the real screens of the product with sample data. Click around — nothing to install." title="See it working">
      <div className="mb-8 flex flex-wrap justify-center gap-2">
        {DEMO_TABS.map(([k, l, Icon]) => (
          <button className={cx('flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-extrabold', tab === k ? 'bg-navy text-white shadow-lg' : 'border border-line bg-white text-slate-700 hover:bg-slate-50')} key={k} onClick={() => setTab(k)} type="button"><Icon size={16} /> {l}</button>
        ))}
      </div>
      {tab === 'guard' ? <GuardDemo /> : tab === 'supervisor' ? <SupervisorDemo /> : tab === 'admin' ? <AdminDemo /> : <ClientDemo />}
    </Section>
  )
}

function ComingSoon() {
  const items: Array<[typeof Nfc, string, string, string[]]> = [
    [Nfc, 'NFC tag checkpoints', 'Guards tap the phone on a sealed NFC tag at each checkpoint instead of scanning a printed QR label.', ['Works in dust, rain and darkness', 'Weather-proof tags, much harder to copy than paper', 'Mix QR and NFC at the same site']],
    [BluetoothConnected, 'Bluetooth SOS button', 'A small panic button the guard wears, paired with the guard app. One press sends the SOS — no need to take out the phone.', ['Rings the supervisor like the app SOS', 'Sends the guard’s GPS location', 'For night duty and lone guards']],
  ]
  return (
    <Section eyebrow="Coming soon" id="coming-soon" sub="On our roadmap for agencies that want even stronger proof and faster help. Ask us to be among the first to try them." title="Next on Guard Patrol">
      <div className="mx-auto grid max-w-4xl gap-4 md:grid-cols-2">
        {items.map(([Icon, title, text, points]) => (
          <div className="relative rounded-3xl border-2 border-dashed border-amber/60 bg-amber-50/40 p-6" key={title}>
            <span className="absolute right-5 top-5 rounded-full bg-navy px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-amber">Coming soon</span>
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-navy"><Icon className="text-amber" size={24} /></span>
            <div className="mt-4 text-lg font-extrabold text-navy">{title}</div>
            <p className="mt-1 text-sm text-slate-600">{text}</p>
            <ul className="mt-3 space-y-1.5 text-sm text-navy">{points.map((x) => <li className="flex gap-2" key={x}><CheckCircle2 className="mt-0.5 shrink-0 text-amber-700" size={16} />{x}</li>)}</ul>
          </div>
        ))}
      </div>
      <div className="mt-6 text-center"><a className="inline-flex items-center gap-2 rounded-2xl border-2 border-navy px-5 py-3 text-sm font-extrabold text-navy hover:bg-navy hover:text-white" href={`${WA}?text=${encodeURIComponent('Hello, please tell me when NFC checkpoints / the Bluetooth SOS button are available for Guard Patrol.')}`} rel="noreferrer" target="_blank"><MessageCircle size={18} /> Tell me when it’s ready</a></div>
    </Section>
  )
}

function How() {
  const steps: Array<[typeof Building2, string, string]> = [
    [MapPinned, 'Add your site', 'Drop a pin on the map, set the check-in radius and the site’s emergency numbers.'],
    [QrCode, 'Checkpoints + QR labels', 'Add each place guards must visit, print the A4 label sheet and stick them up.'],
    [Route, 'Route and schedule', 'Pick the checkpoints and how often — e.g. every hour from 10 PM to 6 AM.'],
    [Users, 'Add guards', 'Import from Excel. Each guard logs in with mobile + PIN and registers the face once.'],
    [BarChart3, 'Watch live', 'Rounds, incidents and SOS live on the dashboard. Reports for clients in one click.'],
  ]
  return (
    <Section eyebrow="How it works" id="how" sub="Most agencies are running their first site the same day. After login, a checklist in the dashboard walks you through each step." title="Live in 5 steps" tone="soft">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {steps.map(([Icon, title, text], i) => (
          <div className="relative rounded-2xl border border-line bg-white p-5" key={title}>
            <div className="mb-3 flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-full bg-amber text-sm font-extrabold text-navy">{i + 1}</span><Icon className="text-navy" size={22} /></div>
            <div className="font-extrabold text-navy">{title}</div>
            <p className="mt-1 text-sm text-slate-600">{text}</p>
          </div>
        ))}
      </div>
    </Section>
  )
}

function Industries() {
  const list: Array<[typeof Factory, string]> = [
    [Factory, 'Factories & plants'], [Home, 'Housing societies'], [Hospital, 'Hospitals'], [Sun, 'Solar plants'], [Warehouse, 'Warehouses'],
    [ShoppingBag, 'Malls & showrooms'], [Landmark, 'Banks & ATMs'], [Building2, 'Offices & IT parks'],
  ]
  return (
    <Section eyebrow="Industries" id="industries" sub="Wherever guards walk a round, Jenix Guard Patrol proves it." title="Made for Indian security agencies">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {list.map(([Icon, l]) => <div className="flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-4" key={l}><Icon className="shrink-0 text-amber-700" size={22} /><span className="text-sm font-bold text-navy">{l}</span></div>)}
      </div>
      <div className="mt-10 grid gap-4 md:grid-cols-2">
        <div className="rounded-3xl bg-navy p-7 text-white">
          <div className="text-xs font-extrabold uppercase tracking-widest text-amber">For the agency</div>
          <ul className="mt-4 space-y-2.5 text-sm">
            {['All sites, guards and rounds on one screen', 'Attendance and overtime ready for payroll', 'Suspicious activity flagged for review', 'Proof to win and keep contracts'].map((x) => <li className="flex gap-2" key={x}><CheckCircle2 className="mt-0.5 shrink-0 text-amber" size={16} /> {x}</li>)}
          </ul>
        </div>
        <div className="rounded-3xl border-2 border-navy p-7">
          <div className="text-xs font-extrabold uppercase tracking-widest text-amber-700">For your client</div>
          <ul className="mt-4 space-y-2.5 text-sm text-navy">
            {['Own login, only their own sites', 'Live rounds and missed checkpoints', 'Incidents with photos and action taken', 'Monthly patrol report as PDF / Excel'].map((x) => <li className="flex gap-2" key={x}><CheckCircle2 className="mt-0.5 shrink-0 text-ok" size={16} /> {x}</li>)}
          </ul>
        </div>
      </div>
    </Section>
  )
}

function Pricing() {
  return (
    <Section eyebrow="Pricing" id="pricing" title="Start free. Pay only when it works for you." tone="dark">
      <div className="mx-auto grid max-w-4xl gap-5 md:grid-cols-2">
        <div className="rounded-3xl bg-amber p-8 text-navy">
          <div className="text-sm font-extrabold uppercase tracking-wide">Free trial</div>
          <div className="mt-2 text-5xl font-extrabold">3 months</div>
          <div className="mt-1 font-bold">completely free — no card needed</div>
          <ul className="mt-5 space-y-2 text-sm font-semibold">
            {['Every feature switched on', 'Guard app on Android phones you already have', 'Setup help on WhatsApp', 'Your data stays yours — export any time'].map((x) => <li className="flex gap-2" key={x}><CheckCircle2 className="mt-0.5 shrink-0" size={16} /> {x}</li>)}
          </ul>
          <a className="mt-6 flex items-center justify-center gap-2 rounded-2xl bg-navy px-6 py-3.5 font-extrabold text-white hover:brightness-110" href={trialLink}>Start free trial <ArrowRight size={18} /></a>
        </div>
        <div className="rounded-3xl border border-white/20 p-8">
          <div className="text-sm font-extrabold uppercase tracking-wide text-amber">After the trial</div>
          <div className="mt-2 text-3xl font-extrabold">Simple per-guard plan</div>
          <p className="mt-2 text-white/75">Quoted by IOTSoft for your number of guards and sites. Monthly or yearly, pay by UPI or bank transfer, GST invoice.</p>
          <ul className="mt-5 space-y-2 text-sm">
            {['No hardware, no readers, no tags to buy', 'Nothing is deleted if a payment is late', 'SOS, check-in and patrols never stop working'].map((x) => <li className="flex gap-2" key={x}><CheckCircle2 className="mt-0.5 shrink-0 text-amber" size={16} /> {x}</li>)}
          </ul>
          <a className="mt-6 flex items-center justify-center gap-2 rounded-2xl border-2 border-white/40 px-6 py-3.5 font-bold hover:bg-white/10" href={demoLink} rel="noreferrer" target="_blank"><MessageCircle size={18} /> Ask for a quote</a>
        </div>
      </div>
    </Section>
  )
}

const FAQ: Array<[string, string]> = [
  ['Does it work without internet, in basements?', 'Yes. Check-in, checkpoint scans, incidents and SOS calls work offline. Everything is saved on the phone and uploads by itself when the network returns — never twice.'],
  ['Which phones are supported?', 'Any Android phone from Android 7 onwards with a front camera and GPS — including low-cost phones. Supervisors use the same app.'],
  ['What stops a guard from cheating?', 'Face match with blink check on the guard’s own registered phone, camera-only QR scanning (no gallery), GPS radius on every scan, fake-location detection and random face checks during rounds.'],
  ['Is face data safe?', 'The face is turned into an encrypted template on our server; raw photos are not kept unless the agency switches it on. Clients never see guards’ face data.'],
  ['Do we need to buy QR tags or readers?', 'No. You print QR labels on any printer from the dashboard. A lost or copied label can be replaced in one click.'],
  ['Is the app in Hindi?', 'Yes. The guard app is in Hindi and English, with large buttons and very little text.'],
  ['What happens to our data if we stop?', 'Nothing is deleted. Management changes pause, but you can still log in, read and export every report.'],
  ['How does SOS reach the supervisor?', 'The supervisor’s phone rings like an alarm, even on silent or locked. If nobody acknowledges in 2 minutes, the agency admin is alerted with WhatsApp too, and the client after 5 minutes if you choose.'],
]

const FAQ_LD = JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) })

function Faq() {
  const [open, setOpen] = useState(0)
  return (
    <Section eyebrow="FAQ" id="faq" title="Questions agencies ask" tone="soft">
      <script dangerouslySetInnerHTML={{ __html: FAQ_LD }} type="application/ld+json" />
      <div className="mx-auto max-w-3xl space-y-2.5">
        {FAQ.map(([q, a], i) => (
          <div className="rounded-2xl border border-line bg-white" key={q}>
            <button className="flex w-full items-center gap-3 px-5 py-4 text-left" onClick={() => setOpen(open === i ? -1 : i)} type="button">
              <span className="flex-1 font-extrabold text-navy">{q}</span><ChevronDown className={cx('shrink-0 text-slate-400 transition', open === i && 'rotate-180')} size={18} />
            </button>
            {open === i ? <p className="px-5 pb-5 text-sm leading-relaxed text-slate-600">{a}</p> : null}
          </div>
        ))}
      </div>
    </Section>
  )
}

function Contact() {
  return (
    <section className="px-5 py-16" id="contact">
      <div className="mx-auto max-w-5xl overflow-hidden rounded-[2rem] bg-gradient-to-br from-navy to-navy-700 p-8 text-white sm:p-12">
        <div className="grid items-center gap-8 md:grid-cols-[1.3fr_1fr]">
          <div>
            <h2 className="text-3xl font-extrabold sm:text-4xl">Ready to prove every patrol?</h2>
            <p className="mt-3 text-white/75">Message us on WhatsApp. We set up your first site with you — usually the same day.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a className="flex items-center gap-2 rounded-2xl bg-[#25D366] px-5 py-3 font-extrabold text-white hover:brightness-95" href={waTrialLink} rel="noreferrer" target="_blank"><MessageCircle size={18} /> WhatsApp us</a>
              <a className="flex items-center gap-2 rounded-2xl border-2 border-white/30 px-5 py-3 font-bold hover:bg-white/10" href={`tel:${PHONE.replace(/\s/g, '')}`}><Phone size={18} /> {PHONE}</a>
            </div>
          </div>
          <div className="space-y-3 text-sm">
            {[[Phone, PHONE, `tel:${PHONE.replace(/\s/g, '')}`], [Mail, EMAIL, `mailto:${EMAIL}`], [Fingerprint, 'Login for existing customers', LOGIN]].map(([Icon, l, href]) => {
              const I = Icon as typeof Phone
              return <a className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3 hover:bg-white/15" href={href as string} key={l as string}><I className="text-amber" size={18} /> {l as string}</a>
            })}
          </div>
        </div>
      </div>
    </section>
  )
}

function Footer() {
  return (
    <footer className="border-t border-line bg-white px-5 py-10">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 sm:flex-row sm:items-center">
        <Logo />
        <div className="flex flex-1 flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600 sm:justify-center">
          {NAV.map(([l, id]) => <a className="hover:text-navy" href={`#${id}`} key={id}>{l}</a>)}
          <a className="hover:text-navy" href={LOGIN}>Login</a>
        </div>
        <div className="text-xs text-slate-500"><a className="font-semibold underline" href="/privacy/">Privacy policy</a> · <a className="font-semibold underline" href="/terms/">Terms</a> · © {new Date().getFullYear()} IOTSoft · Made in India</div>
      </div>
    </footer>
  )
}

/** Floating WhatsApp button (most enquiries in India come this way). */
function WaFab() {
  return <a aria-label="WhatsApp" className="fixed bottom-5 right-5 z-50 grid h-14 w-14 place-items-center rounded-full bg-[#25D366] text-white shadow-xl hover:brightness-95" href={demoLink} rel="noreferrer" target="_blank"><MessageCircle size={26} /></a>
}

export function App() {
  return (
    <div className="min-h-screen bg-white font-sans text-navy">
      <Header />
      <Hero />
      <Disputes />
      <Problem />
      <Features />
      <ComingSoon />
      <Demo />
      <How />
      <Industries />
      <Pricing />
      <Faq />
      <Contact />
      <Footer />
      <WaFab />
    </div>
  )
}

