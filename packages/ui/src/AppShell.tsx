import { useState, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Bell, ChevronDown, LogOut, Menu, Search, ShieldCheck, X } from 'lucide-react'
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
  const [open, setOpen] = useState(false)
  return (
    <div className={cx('relative flex overflow-hidden bg-page', fullScreen ? 'h-[100dvh]' : 'min-h-[760px] rounded-3xl border border-line shadow-card')}>
      {/* Phone / tablet: the menu slides in over the page; PC (lg and up): always shown. */}
      {open ? <button aria-label="Close menu" className="absolute inset-0 z-30 bg-navy/50 lg:hidden" onClick={() => setOpen(false)} type="button" /> : null}
      <aside className={cx('z-40 flex w-64 shrink-0 flex-col bg-navy text-white transition-transform lg:static lg:w-60 lg:translate-x-0', 'absolute inset-y-0 left-0', open ? 'translate-x-0 shadow-2xl' : '-translate-x-full')}>
        <div className="flex items-center gap-2.5 px-5 py-5">
          {brand.logo ? <img alt="" className="h-9 w-9 shrink-0 rounded-xl bg-white object-contain p-0.5" src={brand.logo} /> : <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber"><ShieldCheck className="text-navy" size={20} /></span>}
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-sm font-extrabold">{brand.name}</div>
            <div className="text-[11px] text-white/60">{brand.sub}</div>
          </div>
          <button aria-label="Close menu" className="grid h-9 w-9 place-items-center rounded-lg text-white/70 hover:bg-white/10 lg:hidden" onClick={() => setOpen(false)} type="button"><X size={18} /></button>
        </div>
        {/* Scrolls when the menu is taller than the screen. */}
        <nav className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-3 pb-4 [scrollbar-color:rgba(255,255,255,0.25)_transparent] [scrollbar-width:thin]">
          {nav.map((n) => {
            const head = n.section && n.section !== lastSection ? n.section : null
            if (n.section) lastSection = n.section
            return (
              <div key={n.key}>
                {head ? <div className="px-3 pb-1 pt-4 text-[10px] font-bold uppercase tracking-wider text-white/40">{head}</div> : null}
                <button
                  className={cx('flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[13px] font-semibold transition', active === n.key ? 'bg-white text-navy' : 'text-white/80 hover:bg-white/10')}
                  onClick={() => { setOpen(false); onNav(n.key) }}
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
        <header className="flex h-14 items-center gap-2 border-b border-line bg-white px-3 sm:h-16 sm:gap-3 sm:px-5">
          <button aria-label="Open menu" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line lg:hidden" onClick={() => setOpen(true)} type="button"><Menu size={19} /></button>
          {tools ? (
            <>
              <div className="hidden h-10 flex-1 items-center gap-2 rounded-xl bg-slate-100 px-3 text-sm text-slate-400 md:flex">
                <Search size={16} /> Search guard, site, checkpoint…
              </div>
              <div className="flex-1 md:hidden" />
              <button className="hidden h-10 items-center gap-2 rounded-xl border border-line px-3 text-sm font-semibold sm:flex" type="button">All sites <ChevronDown size={15} /></button>
              <button className="relative grid h-10 w-10 place-items-center rounded-xl border border-line" type="button">
                <Bell size={18} />
                {alerts ? <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-bad px-1 text-[10px] font-bold text-white">{alerts}</span> : null}
              </button>
            </>
          ) : <div className="flex-1" />}
          <div className="flex items-center gap-2 pl-1">
            <Avatar name={user} size={34} />
            <div className="hidden leading-tight sm:block">
              <div className="text-sm font-bold">{user}</div>
              <div className="text-[11px] text-slate-500">{role}</div>
            </div>
            {onLogout ? (
              <button aria-label="Log out" className="ml-2 grid h-10 w-10 place-items-center rounded-xl border border-line text-slate-500 hover:text-bad" onClick={onLogout} title="Log out" type="button"><LogOut size={17} /></button>
            ) : null}
          </div>
        </header>
        {banner ? <div className="px-3 pt-3 sm:px-5 sm:pt-4">{banner}</div> : null}
        <main className="min-w-0 flex-1 overflow-auto p-3 sm:p-5">{children}</main>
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
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  )
}
