import { useState } from 'react'
import {
  BarChart3, Building2, CalendarCheck, CreditCard, FileText, LayoutDashboard, MapPinned, QrCode, Route, Settings, ShieldAlert, Siren, Users,
} from 'lucide-react'
import { AppShell, type NavItem } from '../components/ui/AppShell'
import { Banner } from '../components/ui/basic'
import { PhoneFrame } from '../components/ui/mobile'
import { AdminCheckpoints, AdminDashboard, AdminGuards, AdminPatrolSummary, AdminRoutes, AdminSite } from '../screens/admin/AdminOps'
import { AdminAttendance, AdminFlags, AdminIncidents, AdminReports, AdminSettings, AdminSubscription } from '../screens/admin/AdminBiz'
import { ClientDashboard, SignupPage, SuperAgencies, SuperPlans } from '../screens/other/ClientAndSuper'
import { SUP_SCREENS } from '../screens/supervisor/SupervisorScreens'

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
  { key: 'sub', label: 'Subscription', icon: CreditCard, section: 'Account' },
  { key: 'settings', label: 'Settings', icon: Settings, section: 'Account' },
]

export function AdminPage() {
  const [k, setK] = useState('dash')
  const screens: Record<string, JSX.Element> = {
    dash: <><AdminDashboard /><div className="mt-4"><AdminPatrolSummary /></div></>,
    incidents: <AdminIncidents />, flags: <AdminFlags />, site: <AdminSite />, cp: <AdminCheckpoints />, routes: <AdminRoutes />,
    guards: <AdminGuards />, att: <AdminAttendance />, reports: <AdminReports />, sub: <AdminSubscription />, settings: <AdminSettings />,
  }
  return (
    <>
      <Intro text="Security agency admin and HR / operations. Supervisors get the same web screens limited to their sites. Click the left menu." title="Agency admin (web)" />
      <AppShell active={k} alerts={5} brand={{ name: 'Shield Force', sub: 'Security Services' }} nav={ADMIN_NAV} onNav={setK} role="Agency admin" user="Deepak Agarwal">{screens[k]}</AppShell>
    </>
  )
}

export function SupervisorPage() {
  return (
    <>
      <Intro text="Supervisors use the same Android app as guards; their login opens these screens instead of the guard home." title="Supervisor (Android)" />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(350px,1fr))] gap-x-4 gap-y-8">
        {SUP_SCREENS.map((s) => <PhoneFrame caption={`${s.title} — ${s.note}`} key={s.title}>{s.node}</PhoneFrame>)}
      </div>
    </>
  )
}

const CLIENT_NAV: NavItem[] = [
  { key: 'dash', label: 'My sites', icon: LayoutDashboard },
  { key: 'r', label: 'Reports', icon: FileText },
]
export function ClientPage() {
  const [k, setK] = useState('dash')
  return (
    <>
      <Intro text="For the company that hired the agency: only its own sites, read-only." title="Client dashboard (web)" />
      <AppShell active={k} brand={{ name: 'Shield Force', sub: 'Client portal' }} nav={CLIENT_NAV} onNav={setK} role="Client · Kota Textiles" user="R. K. Agarwal">
        {k === 'dash' ? <ClientDashboard /> : <AdminReports />}
      </AppShell>
    </>
  )
}

const SUPER_NAV: NavItem[] = [
  { key: 'ag', label: 'Agencies', icon: Building2, section: 'Guard Patrol' },
  { key: 'plans', label: 'Plans', icon: BarChart3, section: 'Guard Patrol' },
  { key: 'signup', label: 'Public signup page', icon: Users, section: 'Guard Patrol' },
]
export function SuperPage() {
  const [k, setK] = useState('ag')
  return (
    <>
      <Intro text="Jenix team only. Lives in the existing iotsoft.in billing platform (invoices, UPI / Razorpay, salesmen, commission are already built there)." title="Super admin & subscriptions" />
      <AppShell
        active={k}
        banner={k === 'ag' ? <Banner icon={CreditCard} title="Same subscription flow as FireGuard" tone="info">Signup → trial (billing platform creates the agency through a secure bridge) → invoice → payment link → active. Usage (active guards) is reported daily for invoicing.</Banner> : undefined}
        brand={{ name: 'IOTSoft Billing', sub: 'Super admin' }}
        nav={SUPER_NAV}
        onNav={setK}
        role="Super admin"
        user="Jenix Admin"
      >
        {k === 'ag' ? <SuperAgencies /> : k === 'plans' ? <SuperPlans /> : <SignupPage />}
      </AppShell>
    </>
  )
}

function Intro({ title, text }: { title: string; text: string }) {
  return (
    <div className="mb-4">
      <h1 className="h-page">{title}</h1>
      <p className="text-sm text-slate-500">{text}</p>
    </div>
  )
}
