import type { ReactNode } from 'react'
import { ArrowLeft, Menu, Phone } from 'lucide-react'
import { ConnStrip, G, StatusBadge, cx } from '@jgp/ui'
import { useApp } from '../lib/app'

export const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })
export const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('')

export function Page({ children }: { children: ReactNode }) {
  return <div className={cx('flex min-h-screen flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]', G.page)}>{children}</div>
}

export function Top({ title, onBack, right }: { title: string; onBack?: () => void; right?: ReactNode }) {
  const { t } = useApp()
  return (
    <div className="flex items-center gap-2 px-4 py-3">
      {onBack ? <button aria-label={t('back')} className={cx('grid h-10 w-10 place-items-center rounded-xl', G.card)} onClick={onBack} type="button"><ArrowLeft className={G.text} size={19} /></button> : null}
      <h2 className={cx('flex-1 text-lg font-extrabold', G.text)}>{title}</h2>
      {right}
    </div>
  )
}

/** Kit GuardHeader with the real guard, site and duty state + menu. */
export function GuardHeader() {
  const { boot, t, setView } = useApp()
  if (!boot) return null
  const site = boot.sites[0]
  const onDuty = Boolean(boot.duty)
  return (
    <div className="flex items-center gap-3 px-4 pb-2 pt-3">
      <span className="grid h-11 w-11 place-items-center rounded-full bg-navy text-sm font-bold text-white">{initials(boot.me.name)}</span>
      <div className="min-w-0 flex-1 leading-tight">
        <div className={cx('truncate font-extrabold', G.text)}>{boot.me.name}</div>
        <div className={cx('truncate text-xs', G.muted)}>{[boot.me.empId, site?.name].filter(Boolean).join(' · ') || boot.agency.name}</div>
      </div>
      <StatusBadge solid tone={onDuty ? 'ok' : 'idle'}>{onDuty ? t('onDuty') : t('offDuty')}</StatusBadge>
      <button aria-label={t('menu')} className={cx('grid h-10 w-10 place-items-center rounded-xl', G.card)} onClick={() => setView('menu')} type="button"><Menu className={G.text} size={18} /></button>
    </div>
  )
}

export function Conn() {
  const { online, gpsAcc, gpsOn, pending, t } = useApp()
  return <ConnStrip gps={gpsAcc} gpsOn={gpsOn} online={online} pending={pending} t={t} />
}

/** Site emergency numbers (entered by the admin) — one tap to call, works without internet. */
export function EmergencyCard() {
  const { boot, t } = useApp()
  const sos = boot?.sites[0]?.sos ?? []
  if (!sos.length) return null
  return (
    <div className={cx('p-4', G.card)}>
      <div className={cx('mb-2 text-xs font-bold', G.muted)}>{t('emergencyNumbers')}</div>
      <div className="space-y-2">
        {sos.map((s) => (
          <a className="flex items-center gap-3 rounded-xl bg-bad-soft px-3 py-2.5 active:scale-[.98]" href={`tel:${s.number.replace(/[^\d+]/g, '')}`} key={s.label + s.number}>
            <Phone className="text-bad" size={18} />
            <span className="flex-1"><b className="block text-sm text-navy">{s.label}</b><span className="text-xs text-slate-600">{s.number}</span></span>
            <span className="text-xs font-bold text-bad">{t('call')}</span>
          </a>
        ))}
      </div>
    </div>
  )
}
