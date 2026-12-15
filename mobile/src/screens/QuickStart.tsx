import { useState } from 'react'
import { BookOpen, ChevronDown, X } from 'lucide-react'
import { Button, G, cx } from '@jgp/ui'
import { useApp } from '../lib/app'

const SEEN = 'jgp.quickStartSeen'
const GUARD_STEPS = ['qs1', 'qs2', 'qs3', 'qs4', 'qs5', 'qs6'] as const

function GuardSteps() {
  const { t } = useApp()
  return (
    <ol className="space-y-2">
      {GUARD_STEPS.map((k, i) => (
        <li className="flex gap-2.5 text-sm" key={k}>
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-amber text-xs font-extrabold text-navy">{i + 1}</span>
          <span className={G.text}>{t(k)}</span>
        </li>
      ))}
    </ol>
  )
}

/** Guard home: shown after the first login until "Got it". */
export function QuickStartCard() {
  const { t } = useApp()
  const [seen, setSeen] = useState(() => localStorage.getItem(SEEN) === '1')
  if (seen) return null
  const close = () => { localStorage.setItem(SEEN, '1'); setSeen(true) }
  return (
    <div className={cx('p-4', G.card)}>
      <div className="mb-3 flex items-center gap-2">
        <BookOpen className="text-amber-600" size={20} />
        <b className={cx('flex-1', G.text)}>{t('howToUse')}</b>
        <button aria-label={t('gotIt')} className="p-1 text-slate-400" onClick={close} type="button"><X size={18} /></button>
      </div>
      <GuardSteps />
      <Button className="mt-3" full kind="primary" onClick={close}>{t('gotIt')}</Button>
    </div>
  )
}

/** Guard menu: the same steps, any time. */
export function QuickStartMenu() {
  const { t } = useApp()
  const [open, setOpen] = useState(false)
  return (
    <div className={cx('p-4', G.card)}>
      <button className="flex w-full items-center gap-2 text-left" onClick={() => setOpen(!open)} type="button">
        <BookOpen className="text-amber-600" size={18} />
        <b className={cx('flex-1 text-sm', G.text)}>{t('howToUse')}</b>
        <ChevronDown className={cx('text-slate-400 transition', open && 'rotate-180')} size={18} />
      </button>
      {open ? <div className="mt-3"><GuardSteps /></div> : null}
    </div>
  )
}

const SUP_STEPS = [
  'Keep the SOS alarm card green: allow everything it asks for. On Xiaomi / Redmi / Oppo / Vivo / Realme also turn on Autostart.',
  'When a guard presses SOS this phone rings like an alarm, even when locked or on silent.',
  'Tap Acknowledge — I am handling it, call the guard, then Resolve with a short note.',
  'If nobody acknowledges in 2 minutes, the agency admin is alerted too.',
  'Rounds, attendance and reports are on the web dashboard: guardpatrol.iotsoft.in/app',
]

/** Supervisor / admin home: shown until dismissed; reopen from the link under the list. */
export function SupervisorQuickStart() {
  const [open, setOpen] = useState(() => localStorage.getItem(SEEN) !== '1')
  const close = () => { localStorage.setItem(SEEN, '1'); setOpen(false) }
  if (!open) return <button className="mx-auto flex items-center gap-1.5 py-2 text-xs font-semibold text-slate-500 underline" onClick={() => setOpen(true)} type="button"><BookOpen size={14} /> How this app works</button>
  return (
    <div className={cx('p-4', G.card)}>
      <div className="mb-3 flex items-center gap-2">
        <BookOpen className="text-amber-600" size={20} />
        <b className={cx('flex-1', G.text)}>How this app works</b>
        <button aria-label="Close" className="p-1 text-slate-400" onClick={close} type="button"><X size={18} /></button>
      </div>
      <ol className="space-y-2">
        {SUP_STEPS.map((x, i) => (
          <li className="flex gap-2.5 text-sm" key={x}>
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-amber text-xs font-extrabold text-navy">{i + 1}</span>
            <span className={G.text}>{x}</span>
          </li>
        ))}
      </ol>
      <Button className="mt-3" full kind="primary" onClick={close}>Got it</Button>
    </div>
  )
}
