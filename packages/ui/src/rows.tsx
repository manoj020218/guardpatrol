import type { T } from '@jgp/shared'
import type { ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Circle, Clock, MapPin, ShieldAlert, Siren, WifiOff, XCircle } from 'lucide-react'
import { PATROL_STATUS, type PatrolStatus, type Tone } from '@jgp/shared'
import { TONE_CLASS } from './tones'
import { ProgressBar, StatusBadge, cx } from './basic'

/** One alert in an inbox (admin, supervisor, client). */
export function AlertRow({ kind, text, site, time, tone, action }: { kind: string; text: string; site: string; time: string; tone: Tone; action?: ReactNode }) {
  const Icon = tone === 'bad' ? Siren : tone === 'review' ? ShieldAlert : tone === 'info' ? WifiOff : AlertTriangle
  return (
    <div className="flex items-start gap-3 border-b border-line px-4 py-3 last:border-0">
      <span className={cx('mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg', TONE_CLASS[tone].soft)}>
        <Icon className={TONE_CLASS[tone].text} size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className={cx('text-xs font-bold', TONE_CLASS[tone].text)}>{kind}</span>
          <span className="text-[11px] text-slate-400">{time}</span>
        </div>
        <div className="text-sm font-semibold text-navy">{text}</div>
        <div className="text-xs text-slate-500">{site}</div>
      </div>
      {action}
    </div>
  )
}

/** A patrol instance in a list. */
export function PatrolRow({ route, site, guard, window, status, done, total, flags }: { route: string; site: string; guard: string; window: string; status: PatrolStatus; done: number; total: number; flags?: number }) {
  const meta = PATROL_STATUS[status]
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 border-b border-line px-4 py-3 last:border-0">
      <div className="min-w-0">
        <div className="truncate text-sm font-bold text-navy">{route} <span className="font-medium text-slate-500">· {site}</span></div>
        <div className="flex items-center gap-2 text-xs text-slate-500"><Clock size={12} /> {window} · {guard}{flags ? <span className="font-bold text-review">· {flags} flag{flags > 1 ? 's' : ''}</span> : null}</div>
      </div>
      <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
      <div className="col-span-2 flex items-center gap-3">
        <ProgressBar tone={meta.tone === 'idle' ? 'info' : meta.tone} value={(done / total) * 100} />
        <span className="w-12 text-right text-xs font-bold tabular-nums text-slate-600">{done}/{total}</span>
      </div>
    </div>
  )
}

/** Checkpoint step in the guard's round (vertical stepper). */
export function CheckpointStep({ n, name, status, time, critical, indoor, last, dark, t }: { t?: T; n: number; name: string; status: 'done' | 'next' | 'pending' | 'missed'; time?: string; critical?: boolean; indoor?: boolean; last?: boolean; dark?: boolean }) {
  const icon = status === 'done' ? <CheckCircle2 className="text-ok" size={22} /> : status === 'missed' ? <XCircle className="text-bad" size={22} /> : status === 'next' ? <MapPin className="text-amber-600" size={22} /> : <Circle className="text-slate-300" size={22} />
  return (
    <div className="flex gap-3">
      <div className="flex flex-col items-center">
        {icon}
        {!last ? <span className={cx('my-1 w-0.5 flex-1', status === 'done' ? 'bg-ok' : 'bg-slate-200 dark:bg-white/15')} /> : null}
      </div>
      <div className={cx('mb-3 flex-1 rounded-xl px-3 py-2', status === 'next' ? 'bg-amber-50 ring-2 ring-amber dark:bg-amber/15' : '')}>
        <div className="flex items-center justify-between gap-2">
          <span className={cx('text-sm font-bold', dark ? 'text-white' : 'text-navy', status === 'pending' && 'opacity-70')}>{n}. {name}</span>
          {time ? <span className="text-xs font-semibold text-ok">{time}</span> : null}
        </div>
        <div className="mt-0.5 flex gap-1.5">
          {critical ? <span className="rounded bg-bad-soft px-1.5 text-[10px] font-bold text-bad">{t ? t('tagCritical') : 'CRITICAL'}</span> : null}
          {indoor ? <span className="rounded bg-info-soft px-1.5 text-[10px] font-bold text-info">{t ? t('tagIndoor') : 'INDOOR · GPS relaxed'}</span> : null}
          {status === 'next' ? <span className="rounded bg-amber px-1.5 text-[10px] font-bold text-navy">{t ? t('tagNext') : 'NEXT'}</span> : null}
        </div>
      </div>
    </div>
  )
}

/** Vertical timeline (incident lifecycle, SOS delivery, audit trail). */
export function Timeline({ items }: { items: Array<{ title: string; time: string; by?: string; tone: Tone; note?: string }> }) {
  return (
    <ol className="relative ml-2 border-l-2 border-slate-200">
      {items.map((it, i) => (
        <li className="mb-4 ml-4" key={i}>
          <span className={cx('absolute -left-[7px] mt-1 h-3 w-3 rounded-full ring-4 ring-white', TONE_CLASS[it.tone].dot)} />
          <div className="flex items-center gap-2 text-sm font-bold text-navy">{it.title} <span className="text-xs font-medium text-slate-400">{it.time}</span></div>
          {it.by ? <div className="text-xs text-slate-500">{it.by}</div> : null}
          {it.note ? <div className="mt-1 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">{it.note}</div> : null}
        </li>
      ))}
    </ol>
  )
}

/** Plain data table with sticky header (admin + reports). */
export function DataTable({ cols, rows }: { cols: Array<{ key: string; label: string; align?: 'right' | 'center'; w?: string }>; rows: Array<Record<string, ReactNode>> }) {
  return (
    <div className="overflow-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line text-left">
            {cols.map((c) => (
              <th className={cx('label whitespace-nowrap px-4 py-2.5', c.align === 'right' && 'text-right', c.align === 'center' && 'text-center')} key={c.key} style={{ width: c.w }}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr className="border-b border-line last:border-0 hover:bg-slate-50" key={i}>
              {cols.map((c) => (
                <td className={cx('px-4 py-2.5 align-middle', c.align === 'right' && 'text-right tabular-nums', c.align === 'center' && 'text-center')} key={c.key}>{r[c.key]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
