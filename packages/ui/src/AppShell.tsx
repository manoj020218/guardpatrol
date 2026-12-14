import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Bell, ChevronDown, LogOut, Search, ShieldCheck } from 'lucide-react'
import { Avatar, cx } from './basic'

export type NavItem = { key: string; label: string; icon: LucideIcon; badge?: number; section?: string }

/**
 * Web dashboard layout (agency admin, supervisor web, client, super admin).
 * Role decides the nav items; the brand block shows the agency's logo/name when white-labelled.
 */
export function AppShell({
  role, brand, nav, active, onNav, user, children, banner, alerts = 0, fullScreen, tools = true, onLogout,
}: {
  role: string; brand: { name: string; sub: string; logo?: string | null }; nav: NavItem[]; active: string; onNav: (k: string) => void
  user: string; children: ReactNode; banner?: ReactNode; alerts?: number
  /** Real app: fill the window. Kit: framed card. */ fullScreen?: boolean
  /** Search, site picker and alerts bell (hidden until those features exist). */ tools?: boolean
  onLogout?: () => void
}) {
  let lastSection = ''
  return (
    <div className={cx('flex overflow-hidden bg-page', fullScreen ? 'h-screen' : 'min-h-[760px] rounded-3xl border border-line shadow-card')}>
      <aside className="flex w-60 shrink-0 flex-col bg-navy text-white">
        <div className="flex items-center gap-2.5 px-5 py-5">
          {brand.logo ? <img alt="" className="h-9 w-9 shrink-0 rounded-xl bg-white object-contain p-0.5" src={brand.logo} /> : <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber"><ShieldCheck className="text-navy" size={20} /></span>}
          <div className="leading-tight">
            <div className="text-sm font-extrabold">{brand.name}</div>
            <div className="text-[11px] text-white/60">{brand.sub}</div>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 px-3 pb-4">
          {nav.map((n) => {
            const head = n.section && n.section !== lastSection ? n.section : null
            if (n.section) lastSection = n.section
            return (
              <div key={n.key}>
                {head ? <div className="px-3 pb-1 pt-4 text-[10px] font-bold uppercase tracking-wider text-white/40">{head}</div> : null}
                <button
                  className={cx('flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[13px] font-semibold transition', active === n.key ? 'bg-white text-navy' : 'text-white/80 hover:bg-white/10')}
                  onClick={() => onNav(n.key)}
                  type="button"
                >
                  <n.icon size={17} />
                  <span className="flex-1">{n.label}</span>
                  {n.badge ? <span className={cx('rounded-full px-1.5 text-[10px] font-bold', active === n.key ? 'bg-bad text-white' : 'bg-bad text-white')}>{n.badge}</span> : null}
                </button>
              </div>
            )
          })}
        </nav>
        <div className="border-t border-white/10 px-5 py-3 text-[10.5px] text-white/45">Guard Patrol by Jenix · IOTSoft.in</div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center gap-3 border-b border-line bg-white px-5">
          {tools ? (
            <>
              <div className="flex h-10 flex-1 items-center gap-2 rounded-xl bg-slate-100 px-3 text-sm text-slate-400">
                <Search size={16} /> Search guard, site, checkpoint…
              </div>
              <button className="flex h-10 items-center gap-2 rounded-xl border border-line px-3 text-sm font-semibold" type="button">All sites <ChevronDown size={15} /></button>
              <button className="relative grid h-10 w-10 place-items-center rounded-xl border border-line" type="button">
                <Bell size={18} />
                {alerts ? <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-bad px-1 text-[10px] font-bold text-white">{alerts}</span> : null}
              </button>
            </>
          ) : <div className="flex-1" />}
          <div className="flex items-center gap-2 pl-1">
            <Avatar name={user} size={34} />
            <div className="leading-tight">
              <div className="text-sm font-bold">{user}</div>
              <div className="text-[11px] text-slate-500">{role}</div>
            </div>
            {onLogout ? (
              <button aria-label="Log out" className="ml-2 grid h-10 w-10 place-items-center rounded-xl border border-line text-slate-500 hover:text-bad" onClick={onLogout} title="Log out" type="button"><LogOut size={17} /></button>
            ) : null}
          </div>
        </header>
        {banner ? <div className="px-5 pt-4">{banner}</div> : null}
        <main className="min-w-0 flex-1 overflow-auto p-5">{children}</main>
      </div>
    </div>
  )
}

export function PageHead({ title, sub, actions }: { title: string; sub?: string; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="h-page">{title}</h1>
        {sub ? <p className="text-sm text-slate-500">{sub}</p> : null}
      </div>
      {actions ? <div className="flex gap-2">{actions}</div> : null}
    </div>
  )
}
