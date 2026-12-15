import { useNavigate } from 'react-router-dom'
import { ArrowRight, BellRing, CheckCircle2, Circle, ClipboardCheck, MessageCircle, ShieldAlert, Smartphone } from 'lucide-react'
import { Button, Card, PageHead, cx } from '@jgp/ui'
import { SETUP_STEPS, useSetup } from './SetupGuide'

const SUPPORT_WA = 'https://wa.me/917240226566?text=' + encodeURIComponent('Hi, I need help with Guard Patrol.')

/** How to use the dashboard: the setup steps (ticked from live data for admins) + daily use. */
export function HelpPage() {
  const nav = useNavigate()
  const { counts: c, next, admin } = useSetup()
  return (
    <>
      <PageHead sub="Set up once in this order, then check the Overview every day" title="Help & setup guide" />
      <Card title="Set up Guard Patrol — step by step">
        <ol className="divide-y divide-line">
          {SETUP_STEPS.map((s, i) => {
            const ok = c ? s.done(c) : false
            const isNext = next?.key === s.key
            return (
              <li className={cx('flex flex-wrap items-start gap-3 py-3 sm:flex-nowrap', isNext && '-mx-4 bg-amber-50 px-4')} key={s.key}>
                {ok ? <CheckCircle2 className="mt-0.5 shrink-0 text-ok" size={22} /> : <Circle className={cx('mt-0.5 shrink-0', isNext ? 'text-amber' : 'text-slate-300')} size={22} />}
                <div className="w-[calc(100%-2.5rem)] min-w-0 sm:w-auto sm:flex-1">
                  <div className="text-sm font-bold">{i + 1}. {s.title}{s.optional ? <span className="ml-1 text-xs font-semibold text-slate-400">(recommended)</span> : null}</div>
                  <div className="text-xs text-slate-600">{c ? s.text(c) : s.text({ facesPending: 0 } as never)}</div>
                </div>
                {admin && !ok ? <span className="ml-[2.125rem] sm:ml-0"><Button kind={isNext ? 'accent' : 'ghost'} onClick={() => nav(s.path)} size="sm">{s.button} <ArrowRight size={14} /></Button></span> : null}
              </li>
            )
          })}
        </ol>
      </Card>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Every day">
          <ul className="space-y-3 text-sm">
            <li className="flex gap-3"><ClipboardCheck className="shrink-0 text-navy" size={18} /><span><b>Overview</b> — who is on duty, rounds done or missed, live on the map. Refreshes every 15 seconds.</span></li>
            <li className="flex gap-3"><ShieldAlert className="shrink-0 text-bad" size={18} /><span><b>SOS</b> — a guard holds the red button for 3 seconds. Supervisors' phones ring like an alarm; it escalates to admins if nobody answers.</span></li>
            <li className="flex gap-3"><BellRing className="shrink-0 text-amber-600" size={18} /><span><b>Incidents & Suspicious activity</b> — guards report with photo; flagged scans (far from the checkpoint, fake GPS) wait for your review.</span></li>
            <li className="flex gap-3"><ClipboardCheck className="shrink-0 text-navy" size={18} /><span><b>Reports</b> — attendance and patrol PDFs / Excel for any date range; clients can get a monthly compliance PDF.</span></li>
          </ul>
        </Card>
        <Card title="Guard and supervisor phones">
          <ul className="space-y-3 text-sm">
            <li className="flex gap-3"><Smartphone className="shrink-0 text-navy" size={18} /><span>Install <b>Guard Patrol - by Jenix</b> on Android. Guards log in with mobile number + PIN; supervisors with their email / mobile and password.</span></li>
            <li className="flex gap-3"><Smartphone className="shrink-0 text-navy" size={18} /><span>Allow <b>location, camera and notifications</b> when asked. The guard registers the face once; you approve it under Guards.</span></li>
            <li className="flex gap-3"><BellRing className="shrink-0 text-bad" size={18} /><span>Supervisor phones: open the app once and allow everything the <b>SOS alarm</b> card asks for; on Xiaomi, Redmi, Oppo, Vivo and Realme also turn on <b>Autostart</b> so the alarm rings when the app is closed.</span></li>
          </ul>
          <a className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl border border-line px-4 text-sm font-semibold" href={SUPPORT_WA} rel="noreferrer" target="_blank"><MessageCircle size={16} /> Need help? WhatsApp us</a>
        </Card>
      </div>
    </>
  )
}
