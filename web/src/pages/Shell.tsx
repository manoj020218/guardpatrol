import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { AlertTriangle, ClipboardList, FileText, ShieldAlert, Siren, Building2, CalendarCheck, Clock, QrCode, Route as RouteIcon, ShieldCheck, CreditCard, KeyRound, LifeBuoy, LayoutDashboard, Settings, Smartphone, Users, UserCog } from 'lucide-react'
import { AppShell, EmptyState, type NavItem } from '@jgp/ui'
import { can, type Role } from '@jgp/shared'
import { logoSrc, useAuth } from '../lib/auth'
import { useApi } from '../lib/useApi'
import { SubscriptionBanner } from './SubscriptionBanner'
import { OverviewPage } from './OverviewPage'
import { PeoplePage } from './PeoplePage'
import { SubscriptionPage } from './SubscriptionPage'
import { ChangePasswordPage } from './ChangePasswordPage'
import { SiteEditor, SitesPage } from './SitesPage'
import { SettingsPage } from './SettingsPage'
import { HelpPage } from './HelpPage'
import { AttendancePage } from './AttendancePage'
import { ShiftsPage } from './ShiftsPage'
import { CheckpointsPage } from './CheckpointsPage'
import { RoutesPage } from './RoutesPage'
import { PatrolsPage } from './PatrolsPage'
import { IncidentsPage } from './IncidentsPage'
import { HandoversPage, SosAlarm, SosPage } from './SosPage'
import { ReviewPage } from './ReviewPage'
import { ReportsPage } from './ReportsPage'
import type { SubscriptionInfo } from './types'

const ROLE_LABEL: Record<Role, string> = { agency_admin: 'Agency admin', supervisor: 'Supervisor', client: 'Client', guard: 'Guard' }

/**
 * Menu = only modules that are built. Items of later milestones (sites, checkpoints, routes,
 * attendance, incidents, reports…) are added here as each one is finished — no empty pages.
 */
function navFor(role: Role): NavItem[] {
  const items: NavItem[] = [{ key: '', label: 'Overview', icon: LayoutDashboard, section: 'Monitor' }]
  if (can(role, 'patrols.view')) items.push({ key: 'patrols', label: 'Patrols', icon: ShieldCheck, section: 'Monitor' })
  if (can(role, 'sos.respond')) items.push({ key: 'sos', label: 'SOS', icon: Siren, section: 'Monitor' })
  if (can(role, 'incidents.view')) items.push({ key: 'incidents', label: 'Incidents', icon: AlertTriangle, section: 'Monitor' })
  if (can(role, 'reviews.decide')) items.push({ key: 'review', label: 'Suspicious activity', icon: ShieldAlert, section: 'Monitor' })
  if (can(role, 'attendance.view')) items.push({ key: 'attendance', label: 'Attendance', icon: CalendarCheck, section: 'Monitor' })
  if (can(role, 'attendance.view')) items.push({ key: 'handovers', label: 'Handovers', icon: ClipboardList, section: 'Monitor' })
  if (can(role, 'reports.view')) items.push({ key: 'reports', label: 'Reports', icon: FileText, section: 'Monitor' })
  if (can(role, 'sites.manage')) items.push({ key: 'sites', label: 'Sites', icon: Building2, section: 'Set up' })
  if (can(role, 'patrols.manage')) {
    items.push({ key: 'checkpoints', label: 'Checkpoints', icon: QrCode, section: 'Set up' })
    items.push({ key: 'routes', label: 'Routes', icon: RouteIcon, section: 'Set up' })
  }
  if (can(role, 'users.manage')) {
    items.push({ key: 'guards', label: 'Guards', icon: Users, section: 'Set up' })
    items.push({ key: 'shifts', label: 'Shifts', icon: Clock, section: 'Set up' })
    items.push({ key: 'team', label: 'Team & clients', icon: UserCog, section: 'Set up' })
  }
  if (can(role, 'tenant.manage')) items.push({ key: 'settings', label: 'Settings', icon: Settings, section: 'Account' })
  if (can(role, 'billing.view')) items.push({ key: 'subscription', label: 'Subscription', icon: CreditCard, section: 'Account' })
  if (role !== 'client') items.push({ key: 'help', label: 'Help & setup guide', icon: LifeBuoy, section: 'Account' })
  items.push({ key: 'password', label: 'Change password', icon: KeyRound, section: 'Account' })
  return items
}

export function Shell() {
  const { me, agencyName, brand, logout } = useAuth()
  const nav = useNavigate()
  const loc = useLocation()
  const isAdmin = me ? can(me.role, 'billing.view') : false
  const sub = useApi<SubscriptionInfo>(isAdmin ? '/subscription' : null)
  if (!me) return null

  if (me.role === 'guard') {
    return (
      <div className="grid min-h-screen place-items-center p-6">
        <div className="card max-w-sm p-6 text-center">
          <EmptyState icon={Smartphone} text="Guards use the Guard Patrol (by Jenix) Android app for duty, rounds and SOS." title="Please use the phone app" />
          <button className="mt-2 text-sm font-semibold text-navy underline" onClick={() => void logout()} type="button">Log out</button>
        </div>
      </div>
    )
  }

  const active = loc.pathname.replace(/^\//, '').split('/')[0] ?? ''
  return (
    <AppShell
      active={active}
      banner={<SubscriptionBanner info={sub.data} />}
      brand={{ name: agencyName || 'Guard Patrol', sub: 'Security operations', logo: logoSrc(brand?.logo) }}
      fullScreen
      nav={navFor(me.role)}
      onLogout={() => void logout()}
      onNav={(k) => nav(`/${k}`)}
      role={ROLE_LABEL[me.role]}
      tools={false}
      user={me.name}
    >
      {can(me.role, 'sos.respond') ? <SosAlarm /> : null}
      <Routes>
        <Route element={<OverviewPage info={sub.data} />} path="/" />
        {can(me.role, 'users.manage') ? <Route element={<PeoplePage kind="guards" onChange={sub.reload} />} path="/guards" /> : null}
        {can(me.role, 'users.manage') ? <Route element={<PeoplePage kind="team" onChange={sub.reload} />} path="/team" /> : null}
        {can(me.role, 'attendance.view') ? <Route element={<AttendancePage />} path="/attendance" /> : null}
        {can(me.role, 'users.manage') ? <Route element={<ShiftsPage />} path="/shifts" /> : null}
        {can(me.role, 'patrols.view') ? <Route element={<PatrolsPage />} path="/patrols" /> : null}
        {can(me.role, 'incidents.view') ? <Route element={<IncidentsPage />} path="/incidents" /> : null}
        {can(me.role, 'sos.respond') ? <Route element={<SosPage />} path="/sos" /> : null}
        {can(me.role, 'attendance.view') ? <Route element={<HandoversPage />} path="/handovers" /> : null}
        {can(me.role, 'reviews.decide') ? <Route element={<ReviewPage />} path="/review" /> : null}
        {can(me.role, 'reports.view') ? <Route element={<ReportsPage />} path="/reports" /> : null}
        {can(me.role, 'patrols.manage') ? <Route element={<CheckpointsPage />} path="/checkpoints" /> : null}
        {can(me.role, 'patrols.manage') ? <Route element={<RoutesPage />} path="/routes" /> : null}
        {can(me.role, 'sites.manage') ? <Route element={<SitesPage />} path="/sites" /> : null}
        {can(me.role, 'sites.manage') ? <Route element={<SiteEditor onChange={sub.reload} />} path="/sites/:id" /> : null}
        {can(me.role, 'tenant.manage') ? <Route element={<SettingsPage />} path="/settings" /> : null}
        {isAdmin ? <Route element={<SubscriptionPage info={sub.data} />} path="/subscription" /> : null}
        {me.role !== 'client' ? <Route element={<HelpPage />} path="/help" /> : null}
        <Route element={<ChangePasswordPage />} path="/password" />
        <Route element={<Navigate replace to="/" />} path="*" />
      </Routes>
    </AppShell>
  )
}
