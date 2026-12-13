import { useEffect, useState } from 'react'
import { G, cx } from '@jgp/ui'
import { api } from '../lib/api'
import { useApp } from '../lib/app'
import type { Duty } from '../lib/types'
import { Page, Top, hhmm } from './parts'

/** Kit G15: month summary + daily duty list. */
export function HistoryScreen() {
  const { t, setView } = useApp()
  const [duties, setDuties] = useState<Duty[] | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => { api<{ duties: Duty[] }>('/mobile/duty/history').then((r) => setDuties(r.duties)).catch(() => setError(true)) }, [])
  const done = (duties ?? []).filter((d) => d.status === 'completed')
  const mins = done.reduce((s, d) => s + (d.workedMin ?? 0), 0)
  const days = new Set((duties ?? []).map((d) => d.shiftDate)).size
  const month = new Date().toLocaleDateString('en-IN', { month: 'short' })
  return (
    <Page>
      <Top onBack={() => setView('home')} title={t('history')} />
      <div className="grid grid-cols-2 gap-2 px-4">
        {[[t('present'), String(days)], [t('hours'), `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}`]].map(([k, v]) => (
          <div className={cx('p-3 text-center', G.card)} key={k}><div className={cx('text-xl font-extrabold', G.text)}>{v}</div><div className={cx('text-[11px]', G.muted)}>{k} · {month}</div></div>
        ))}
      </div>
      <div className="mt-3 flex-1 space-y-2 overflow-auto px-4 pb-6">
        {error ? <p className={cx('p-4 text-center text-sm', G.muted)}>{t('errNetwork')}</p> : duties === null ? <p className={cx('p-4 text-center text-sm', G.muted)}>…</p> : duties.length === 0 ? <p className={cx('p-4 text-center text-sm', G.muted)}>{t('noDuties')}</p> : duties.map((d) => {
          const flagged = [...(d.in?.flags ?? []), ...(d.out?.flags ?? [])].length > 0
          const manual = d.in?.method === 'manual' || d.out?.method === 'manual'
          return (
            <div className={cx('flex items-center gap-3 px-4 py-3', G.card)} key={d.id}>
              <span className={cx('h-10 w-1.5 rounded-full', flagged ? 'bg-warn' : d.status === 'on_duty' ? 'bg-info' : 'bg-ok')} />
              <div className="flex-1">
                <div className={cx('text-sm font-bold', G.text)}>{new Date(`${d.shiftDate}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</div>
                <div className={cx('text-xs', G.muted)}>{d.in ? hhmm(d.in.at) : ''} – {d.out ? hhmm(d.out.at) : t('onDuty')}{manual ? ` · ${t('manual')}` : ''}</div>
              </div>
              <span className={cx('text-xs font-semibold', G.muted)}>{d.workedMin != null ? `${Math.floor(d.workedMin / 60)}:${String(d.workedMin % 60).padStart(2, '0')} h` : ''}</span>
            </div>
          )
        })}
      </div>
    </Page>
  )
}
