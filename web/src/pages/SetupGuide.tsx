import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Circle, Rocket, X } from 'lucide-react'
import { Button, cx } from '@jgp/ui'
import { can } from '@jgp/shared'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/useApi'

type Counts = { sites: number; checkpoints: number; routes: number; guards: number; guardsOnSite: number; facesApproved: number; facesPending: number; supervisors: number; emergency: number; duties: number; scans: number }

/** The order an agency sets up Guard Patrol. Same order as the agency quick-start guide. */
export const SETUP_STEPS: Array<{ key: string; title: string; text: (c: Counts) => string; path: string; button: string; done: (c: Counts) => boolean; optional?: boolean }> = [
  { key: 'site', title: 'Add your first site', text: () => 'The premises you guard: place it on the map and set the check-in area.', path: '/sites/new', button: 'Add site', done: (c) => c.sites > 0 },
  { key: 'checkpoints', title: 'Add checkpoints and print the QR labels', text: () => 'One checkpoint for each place guards must visit (gate, DG room, parking…). Print the labels and stick them up.', path: '/checkpoints', button: 'Add checkpoints', done: (c) => c.checkpoints > 0 },
  { key: 'route', title: 'Create a patrol route and its schedule', text: () => 'Which checkpoints, in what order, and how often (e.g. every hour from 10 PM to 6 AM).', path: '/routes', button: 'Create route', done: (c) => c.routes > 0 },
  { key: 'guards', title: 'Add guards and assign them to the site', text: () => 'Mobile number + PIN for each guard. Every guard on duty at the site walks its rounds.', path: '/guards?add=1', button: 'Add guards', done: (c) => c.guardsOnSite > 0 },
  { key: 'faces', title: 'Guards install the app — approve their face', text: (c) => c.facesPending ? `${c.facesPending} face${c.facesPending === 1 ? '' : 's'} waiting for your approval.` : 'Press "Send app" next to each guard: WhatsApp opens with the Play Store link and their login. They install, log in and register their face; you approve it here.', path: '/guards', button: 'Send app to guards', done: (c) => c.facesApproved > 0 },
  { key: 'supervisor', title: 'Add a supervisor for SOS alarms', text: () => 'Their phone rings when a guard presses SOS. On Xiaomi / Oppo / Vivo phones turn on Autostart for the app.', path: '/team', button: 'Add supervisor', done: (c) => c.supervisors > 0, optional: true },
  { key: 'emergency', title: 'Add local emergency numbers', text: () => 'Police, fire, ambulance or your control room — shown as one-tap call buttons on the guard\'s SOS screen.', path: '/settings', button: 'Add numbers', done: (c) => c.emergency > 0, optional: true },
  { key: 'patrol', title: 'First duty and patrol', text: () => 'The guard starts duty with a face check and scans the QR labels on the round. Watch it live on this page.', path: '/patrols', button: 'Open patrols', done: (c) => c.scans > 0 },
]

/** Setup progress for agency admins; null for others or until loaded. */
export function useSetup() {
  const { me } = useAuth()
  const admin = Boolean(me && can(me.role, 'tenant.manage'))
  const q = useApi<{ counts: Counts }>(admin ? '/setup' : null)
  const c = q.data?.counts ?? null
  const next = c ? SETUP_STEPS.find((s) => !s.done(c)) ?? null : null
  return { counts: c, next, reload: q.reload, admin }
}

const HIDE = 'jgp.setupHidden'

/** Overview card: the whole checklist, next step highlighted. Hidden once everything is done (or by the admin). */
export function SetupGuide() {
  const nav = useNavigate()
  const { counts: c, next } = useSetup()
  const [hidden, setHidden] = useState(() => sessionStorage.getItem(HIDE) === '1')
  if (!c || !next || hidden) return null
  const done = SETUP_STEPS.filter((s) => s.done(c)).length
  return (
    <div className="card mb-4 overflow-hidden">
      <div className="flex items-center gap-3 border-b border-line bg-navy px-4 py-3 text-white">
        <Rocket className="shrink-0 text-amber" size={20} />
        <div className="min-w-0 flex-1">
          <div className="font-extrabold">Getting started</div>
          <div className="text-xs text-white/70">{done} of {SETUP_STEPS.length} steps done · follow them in order</div>
        </div>
        <button aria-label="Hide guide" className="grid h-8 w-8 place-items-center rounded-lg text-white/60 hover:bg-white/10" onClick={() => { sessionStorage.setItem(HIDE, '1'); setHidden(true) }} title="Hide for now (the full guide is under Help & setup guide)" type="button"><X size={16} /></button>
      </div>
      <div className="h-1.5 bg-slate-100"><div className="h-full bg-amber transition-all" style={{ width: `${(done / SETUP_STEPS.length) * 100}%` }} /></div>
      <ol className="divide-y divide-line">
        {SETUP_STEPS.map((s, i) => {
          const ok = s.done(c)
          const isNext = s.key === next.key
          return (
            <li className={cx('flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap', isNext && 'bg-amber-50')} key={s.key}>
              {ok ? <CheckCircle2 className="shrink-0 text-ok" size={22} /> : <Circle className={cx('shrink-0', isNext ? 'text-amber' : 'text-slate-300')} size={22} />}
              <div className="w-[calc(100%-2.5rem)] min-w-0 sm:w-auto sm:flex-1">
                <div className={cx('text-sm font-bold', ok && 'text-slate-400 line-through')}>{i + 1}. {s.title}{s.optional ? <span className="ml-1 text-xs font-semibold text-slate-400">(recommended)</span> : null}</div>
                {isNext || (!ok && s.key === 'faces' && c.facesPending) ? <div className="text-xs text-slate-600">{s.text(c)}</div> : null}
              </div>
              {!ok ? <span className="ml-[2.125rem] sm:ml-0"><Button kind={isNext ? 'accent' : 'ghost'} onClick={() => nav(s.path)} size="sm">{s.button} <ArrowRight size={14} /></Button></span> : null}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/** Shows the agency's next setup step at the bottom of a setup page ("Site saved ✓ — next: add checkpoints"). */
export function NextStep({ after, refresh }: { after: string; refresh?: unknown }) {
  const nav = useNavigate()
  const { counts: c, next, reload } = useSetup()
  useEffect(() => { if (refresh !== undefined) void reload() }, [refresh, reload])
  if (!c || !next || next.key === after) return null
  const stepDone = SETUP_STEPS.find((s) => s.key === after)
  if (!stepDone || !stepDone.done(c)) return null
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-amber/40 bg-amber-50 px-4 py-3">
      <CheckCircle2 className="shrink-0 text-ok" size={22} />
      <div className="w-[calc(100%-2.5rem)] min-w-0 sm:w-auto sm:flex-1">
        <div className="text-sm font-extrabold">Next: {next.title}</div>
        <div className="text-xs text-slate-600">{next.text(c)}</div>
      </div>
      <span className="ml-[2.125rem] sm:ml-0"><Button kind="accent" onClick={() => nav(next.path)} size="sm">{next.button} <ArrowRight size={14} /></Button></span>
    </div>
  )
}
