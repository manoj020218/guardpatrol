import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import type { Tone } from '@jgp/shared'
import { TONE_CLASS } from './tones'

const cx = (...c: Array<string | false | undefined | null>) => c.filter(Boolean).join(' ')

/* ---------- Button ---------- */
type ButtonKind = 'primary' | 'accent' | 'ghost' | 'danger' | 'success' | 'subtle'
const BTN: Record<ButtonKind, string> = {
  primary: 'bg-navy text-white hover:bg-navy-700 shadow-[0_10px_20px_-12px_rgba(22,35,63,.6)]',
  accent: 'bg-amber text-navy hover:bg-amber-600 shadow-[0_10px_20px_-12px_rgba(245,166,35,.8)]',
  ghost: 'bg-white text-navy border border-slate-300 hover:bg-slate-50',
  danger: 'bg-bad text-white hover:bg-red-700',
  success: 'bg-ok text-white hover:bg-green-700',
  subtle: 'bg-navy-50 text-navy hover:bg-navy-100',
}
export function Button({
  kind = 'primary', size = 'md', icon: Icon, children, onClick, disabled, full, className, type = 'button',
}: {
  kind?: ButtonKind; size?: 'sm' | 'md' | 'lg' | 'xl'; icon?: LucideIcon; children?: ReactNode
  onClick?: () => void; disabled?: boolean; full?: boolean; className?: string; type?: 'button' | 'submit'
}) {
  const sz = { sm: 'h-8 px-3 text-xs rounded-lg', md: 'h-10 px-4 text-sm rounded-xl', lg: 'h-12 px-5 text-[15px] rounded-xl', xl: 'h-16 px-6 text-lg rounded-2xl' }[size]
  return (
    <button
      className={cx('inline-flex items-center justify-center gap-2 font-semibold transition active:scale-[.98] disabled:opacity-50 disabled:pointer-events-none', BTN[kind], sz, full && 'w-full', className)}
      disabled={disabled}
      onClick={onClick}
      type={type}
    >
      {Icon ? <Icon size={size === 'xl' ? 24 : size === 'sm' ? 14 : 17} strokeWidth={2.2} /> : null}
      {children}
    </button>
  )
}

/* ---------- Card ---------- */
export function Card({ title, action, children, className, pad = true }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cx('card', className)}>
      {title ? (
        <header className="flex items-center justify-between gap-3 px-4 pt-3.5 pb-2">
          <h3 className="h-sec">{title}</h3>
          {action}
        </header>
      ) : null}
      <div className={pad ? 'px-4 pb-4 pt-1' : ''}>{children}</div>
    </section>
  )
}

/* ---------- Status badge / dot ---------- */
export function StatusBadge({ tone, children, solid, size = 'md' }: { tone: Tone; children: ReactNode; solid?: boolean; size?: 'sm' | 'md' }) {
  const t = TONE_CLASS[tone]
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full font-semibold whitespace-nowrap', solid ? t.solid : t.badge, size === 'sm' ? 'px-2 py-0.5 text-[10.5px]' : 'px-2.5 py-1 text-xs')}>
      {!solid ? <span className={cx('h-1.5 w-1.5 rounded-full', t.dot)} /> : null}
      {children}
    </span>
  )
}
export function StatusDot({ tone, pulse }: { tone: Tone; pulse?: boolean }) {
  return (
    <span className="relative inline-flex h-2.5 w-2.5">
      {pulse ? <span className={cx('absolute inset-0 rounded-full opacity-60 animate-ping', TONE_CLASS[tone].dot)} /> : null}
      <span className={cx('relative h-2.5 w-2.5 rounded-full', TONE_CLASS[tone].dot)} />
    </span>
  )
}

/* ---------- Verification chip: one check result (QR / GPS / Face / Photo) ---------- */
export function VerifyChip({ icon: Icon, label, tone, detail }: { icon: LucideIcon; label: string; tone: Tone; detail?: string }) {
  const t = TONE_CLASS[tone]
  return (
    <div className={cx('flex items-center gap-2 rounded-xl px-2.5 py-2', t.soft)}>
      <Icon className={t.text} size={16} strokeWidth={2.4} />
      <div className="leading-tight">
        <div className={cx('text-xs font-bold', t.text)}>{label}</div>
        {detail ? <div className="text-[10.5px] text-slate-600">{detail}</div> : null}
      </div>
    </div>
  )
}

/* ---------- KPI tile ---------- */
export function KpiTile({ icon: Icon, label, value, sub, tone }: { icon: LucideIcon; label: string; value: ReactNode; sub?: ReactNode; tone?: Tone }) {
  return (
    <div className="card px-4 py-3.5">
      <div className="flex items-center justify-between">
        <span className="label">{label}</span>
        <span className={cx('grid h-8 w-8 place-items-center rounded-lg', tone ? TONE_CLASS[tone].soft : 'bg-navy-50')}>
          <Icon className={tone ? TONE_CLASS[tone].text : 'text-navy'} size={16} />
        </span>
      </div>
      <div className={cx('mt-1.5 text-[26px] font-extrabold tracking-tight tabular-nums', tone ? TONE_CLASS[tone].text : 'text-navy')}>{value}</div>
      {sub ? <div className="text-xs text-slate-500">{sub}</div> : null}
    </div>
  )
}

/* ---------- Progress ---------- */
export function ProgressRing({ value, size = 64, stroke = 7, tone = 'ok', label }: { value: number; size?: number; stroke?: number; tone?: Tone; label?: ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const color = { ok: '#16A34A', warn: '#D97706', bad: '#DC2626', info: '#2563EB', review: '#7C3AED', idle: '#64748B' }[tone]
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg height={size} width={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" className="text-slate-200" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - (c * Math.min(100, value)) / 100} />
      </svg>
      <div className="absolute text-center text-sm font-extrabold tabular-nums">{label ?? `${Math.round(value)}%`}</div>
    </div>
  )
}
export function ProgressBar({ value, tone = 'ok' }: { value: number; tone?: Tone }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
      <div className={cx('h-full rounded-full', TONE_CLASS[tone].dot)} style={{ width: `${Math.min(100, value)}%` }} />
    </div>
  )
}

/* ---------- Form controls ---------- */
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-slate-600">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[11px] text-slate-500">{hint}</span> : null}
    </label>
  )
}
export function Toggle({ on, onChange, label }: { on: boolean; onChange?: (v: boolean) => void; label?: string }) {
  return (
    <button aria-checked={on} aria-label={label} className={cx('relative h-6 w-11 shrink-0 rounded-full transition', on ? 'bg-ok' : 'bg-slate-300')} onClick={() => onChange?.(!on)} role="switch" type="button">
      <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', on ? 'left-[22px]' : 'left-0.5')} />
    </button>
  )
}
export function Tabs<T extends string>({ value, options, onChange }: { value: T; options: Array<{ value: T; label: string; count?: number }>; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex gap-1 rounded-xl border border-line bg-slate-100 p-1">
      {options.map((o) => (
        <button
          className={cx('rounded-lg px-3 py-1.5 text-xs font-semibold transition', value === o.value ? 'bg-white text-navy shadow-sm' : 'text-slate-500 hover:text-navy')}
          key={o.value}
          onClick={() => onChange(o.value)}
          type="button"
        >
          {o.label}
          {o.count !== undefined ? <span className="ml-1.5 rounded-full bg-navy-50 px-1.5 text-[10px] text-navy">{o.count}</span> : null}
        </button>
      ))}
    </div>
  )
}
export function Avatar({ name, size = 36, tone }: { name: string; size?: number; tone?: Tone }) {
  const initials = name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase()
  return (
    <span className={cx('grid shrink-0 place-items-center rounded-full font-bold', tone ? TONE_CLASS[tone].soft + ' ' + TONE_CLASS[tone].text : 'bg-navy-50 text-navy')} style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {initials}
    </span>
  )
}

/* ---------- Banner (subscription / offline / info) ---------- */
export function Banner({ tone, icon: Icon, title, children, action }: { tone: Tone; icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) {
  const t = TONE_CLASS[tone]
  return (
    <div className={cx('flex items-start gap-3 rounded-2xl border px-4 py-3', t.soft, 'border-black/5')}>
      <Icon className={cx('mt-0.5 shrink-0', t.text)} size={18} />
      <div className="flex-1 text-sm">
        <div className={cx('font-bold', t.text)}>{title}</div>
        {children ? <div className="mt-0.5 text-slate-700">{children}</div> : null}
      </div>
      {action}
    </div>
  )
}

export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="grid place-items-center gap-2 py-10 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-navy-50"><Icon className="text-navy" size={22} /></span>
      <div className="font-bold">{title}</div>
      {text ? <div className="max-w-xs text-sm text-slate-500">{text}</div> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  )
}

export { cx }
