import { StoreShot } from './pages/StoreShot'
import { useEffect, useState } from 'react'
import { Shield } from 'lucide-react'
import { cx } from '@jgp/ui'
import { FlowsPage, KitPage, OverviewPage } from './pages/InfoPages'
import { GuardAppPage } from './pages/GuardAppPage'
import { AdminPage, ClientPage, SuperPage, SupervisorPage } from './pages/RolePages'

const PAGES: Array<{ key: string; label: string }> = [
  { key: 'overview', label: 'Overview' },
  { key: 'flows', label: 'Flows' },
  { key: 'kit', label: 'Components' },
  { key: 'guard', label: 'Guard app' },
  { key: 'supervisor', label: 'Supervisor' },
  { key: 'admin', label: 'Agency admin' },
  { key: 'client', label: 'Client' },
  { key: 'super', label: 'Super admin & billing' },
]

/** Hash navigation so the built kit works from any static host or a plain folder. */
function usePage(): [string, (p: string) => void] {
  const read = () => window.location.hash.replace(/^#\/?/, '') || 'overview'
  const [page, setPage] = useState(read)
  useEffect(() => {
    const on = () => setPage(read())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return [page, (p: string) => { window.location.hash = p; window.scrollTo(0, 0) }]
}

export function App() {
  const [page, go] = usePage()
  if (page.startsWith('store/')) return <StoreShot shot={page.slice(6)} />
  return (
    <div className="min-h-screen">
      <header className="no-print sticky top-0 z-50 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1500px] items-center gap-4 px-5 py-2.5">
          <button className="flex items-center gap-2" onClick={() => go('overview')} type="button">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-navy"><Shield className="text-amber" size={17} /></span>
            <span className="text-sm font-extrabold">Guard Patrol <span className="font-medium text-slate-400">UI kit</span></span>
          </button>
          <nav className="flex flex-1 gap-1 overflow-x-auto">
            {PAGES.map((p) => (
              <button className={cx('whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] font-semibold', page === p.key ? 'bg-navy text-white' : 'text-slate-600 hover:bg-slate-100')} key={p.key} onClick={() => go(p.key)} type="button">{p.label}</button>
            ))}
          </nav>
          <span className="hidden text-[11px] text-slate-400 lg:block">Demo data · for approval</span>
        </div>
      </header>
      <main className="mx-auto max-w-[1500px] p-5">
        {page === 'flows' ? <FlowsPage /> : page === 'kit' ? <KitPage /> : page === 'guard' ? <GuardAppPage /> : page === 'supervisor' ? <SupervisorPage /> : page === 'admin' ? <AdminPage /> : page === 'client' ? <ClientPage /> : page === 'super' ? <SuperPage /> : <OverviewPage go={go} />}
      </main>
    </div>
  )
}
