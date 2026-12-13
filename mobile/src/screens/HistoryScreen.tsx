import { useEffect, useState } from 'react'
import { G, cx } from '@jgp/ui'
import { api, ApiError, post } from '../lib/api'
import { useApp } from '../lib/app'
import type { Duty } from '../lib/types'
import { Page, Top, hhmm } from './parts'

/** Kit G15: month summary + daily duty list. */
export function HistoryScreen() {
  const { t, setView } = useApp()
  const [duties, setDuties] = useState<Duty[] | null>(null)
  const [error, setError] = useState(false)
  const [fix, setFix] = useState<string | null>(null)
  const [reqs, setReqs] = useState<Req[]>([])
  const loadReqs = () => { api<{ corrections: Req[] }>('/mobile/corrections').then((r) => setReqs(r.corrections)).catch(() => undefined) }
  useEffect(() => { api<{ duties: Duty[] }>('/mobile/duty/history').then((r) => setDuties(r.duties)).catch(() => setError(true)); loadReqs() }, [])
  if (fix !== null) return <FixDay date={fix} onClose={(sent) => { setFix(null); if (sent) loadReqs() }} />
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
        <button className={cx('w-full px-4 py-3 text-left', G.card)} onClick={() => setFix(yesterday())} type="button">
          <div className={cx('text-sm font-bold', G.text)}>✎ {t('fixDay')}</div>
          <div className={cx('text-xs', G.muted)}>{t('fixHint')}</div>
        </button>
        {reqs.length ? <div className={cx('px-1 pt-1 text-xs font-bold uppercase', G.muted)}>{t('myRequests')}</div> : null}
        {reqs.slice(0, 5).map((c) => (
          <div className={cx('flex items-center gap-3 px-4 py-2.5', G.card)} key={c.id}>
            <div className="flex-1">
              <div className={cx('text-sm font-bold', G.text)}>{dayText(c.date)} · {c.kind === 'leave' ? t('fixLeave') : [c.inTime, c.outTime].filter(Boolean).join(' – ')}</div>
              {c.decisionNote ? <div className={cx('text-xs', G.muted)}>{c.decisionNote}</div> : null}
            </div>
            <span className={cx('rounded-full px-2 py-0.5 text-[11px] font-bold', c.status === 'approved' ? 'bg-ok-soft text-ok' : c.status === 'rejected' ? 'bg-bad-soft text-bad' : 'bg-warn-soft text-warn')}>{t(c.status === 'approved' ? 'reqApproved' : c.status === 'rejected' ? 'reqRejected' : 'reqPending')}</span>
          </div>
        ))}
        {error ? <p className={cx('p-4 text-center text-sm', G.muted)}>{t('errNetwork')}</p> : duties === null ? <p className={cx('p-4 text-center text-sm', G.muted)}>…</p> : duties.length === 0 ? <p className={cx('p-4 text-center text-sm', G.muted)}>{t('noDuties')}</p> : duties.map((d) => {
          const flagged = [...(d.in?.flags ?? []), ...(d.out?.flags ?? [])].length > 0
          const manual = d.in?.method === 'manual' || d.out?.method === 'manual'
          return (
            <button className={cx('flex w-full items-center gap-3 px-4 py-3 text-left', G.card)} key={d.id} onClick={() => setFix(d.shiftDate)} type="button">
              <span className={cx('h-10 w-1.5 rounded-full', flagged ? 'bg-warn' : d.status === 'on_duty' ? 'bg-info' : 'bg-ok')} />
              <div className="flex-1">
                <div className={cx('text-sm font-bold', G.text)}>{new Date(`${d.shiftDate}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</div>
                <div className={cx('text-xs', G.muted)}>{d.in ? hhmm(d.in.at) : ''} – {d.out ? hhmm(d.out.at) : t('onDuty')}{manual ? ` · ${t('manual')}` : ''}</div>
              </div>
              <span className={cx('text-xs font-semibold', G.muted)}>{d.workedMin != null ? `${Math.floor(d.workedMin / 60)}:${String(d.workedMin % 60).padStart(2, '0')} h` : ''}</span>
            </button>
          )
        })}
      </div>
    </Page>
  )
}

type Req = { id: string; date: string; kind: 'times' | 'leave'; inTime: string | null; outTime: string | null; status: 'pending' | 'approved' | 'rejected'; decisionNote: string | null }
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const yesterday = () => ymd(new Date(Date.now() - 86_400_000))
const dayText = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
const field = 'mt-1 h-12 w-full rounded-xl border border-line bg-white px-3 text-base text-navy dark:border-white/10 dark:bg-navy-700 dark:text-white'

/** Guard asks the supervisor to fix a day (missed check-out, dead phone, leave). Online only. */
function FixDay({ date: start, onClose }: { date: string; onClose: (sent: boolean) => void }) {
  const { t } = useApp()
  const [date, setDate] = useState(start)
  const [kind, setKind] = useState<'times' | 'leave'>('times')
  const [inTime, setIn] = useState('')
  const [outTime, setOut] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const ok = reason.trim().length >= 3 && (kind === 'leave' || inTime || outTime)
  const send = async () => {
    setBusy(true); setMsg(null)
    try {
      await post('/mobile/corrections', { date, kind, reason: reason.trim(), ...(kind === 'times' ? { ...(inTime ? { inTime } : {}), ...(outTime ? { outTime } : {}) } : {}) })
      setSent(true); setMsg(t('fixSent'))
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'NETWORK'
      setMsg(t(code === 'ALREADY_PENDING' ? 'errAlreadyPending' : code === 'DATE_RANGE' ? 'errDateRange' : code === 'NETWORK' ? 'errNetwork' : 'errGeneric'))
    } finally { setBusy(false) }
  }
  const tab = (k: 'times' | 'leave', label: string) => <button className={cx('h-11 flex-1 rounded-xl text-sm font-bold', kind === k ? 'bg-navy text-white' : cx(G.card, G.text))} onClick={() => setKind(k)} type="button">{label}</button>
  return (
    <Page>
      <Top onBack={() => onClose(sent)} title={t('fixDay')} />
      <div className="flex-1 space-y-3 overflow-auto px-4 pb-6">
        <label className={cx('block text-xs font-bold', G.muted)}>{t('fixDate')}<input className={field} max={ymd(new Date())} min={ymd(new Date(Date.now() - 31 * 86_400_000))} onChange={(e) => setDate(e.target.value)} type="date" value={date} /></label>
        <div className="flex gap-2">{tab('times', t('fixTimes'))}{tab('leave', t('fixLeave'))}</div>
        {kind === 'times' ? (
          <div className="grid grid-cols-2 gap-2">
            <label className={cx('block text-xs font-bold', G.muted)}>{t('checkIn')}<input className={field} onChange={(e) => setIn(e.target.value)} type="time" value={inTime} /></label>
            <label className={cx('block text-xs font-bold', G.muted)}>{t('checkOut')}<input className={field} onChange={(e) => setOut(e.target.value)} type="time" value={outTime} /></label>
          </div>
        ) : null}
        <label className={cx('block text-xs font-bold', G.muted)}>{t('fixReason')}<textarea className={cx(field, 'h-24 py-2')} maxLength={300} onChange={(e) => setReason(e.target.value)} value={reason} /></label>
        {msg ? <p className={cx('text-sm font-semibold', sent ? 'text-ok' : 'text-bad')}>{msg}</p> : null}
        {sent ? (
          <button className="h-14 w-full rounded-2xl bg-navy text-base font-bold text-white" onClick={() => onClose(true)} type="button">{t('done')}</button>
        ) : (
          <button className="h-14 w-full rounded-2xl bg-navy text-base font-bold text-white disabled:opacity-40" disabled={busy || !ok} onClick={() => void send()} type="button">{busy ? '…' : t('send')}</button>
        )}
      </div>
    </Page>
  )
}
