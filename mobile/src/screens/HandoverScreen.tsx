import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Circle, ScanFace } from 'lucide-react'
import { HANDOVER_CHECKLIST, type HandoverItem } from '@jgp/shared'
import { Avatar, Button, G, StatusBadge, cx } from '@jgp/ui'
import { NetworkError, api, post } from '../lib/api'
import { useApp } from '../lib/app'
import { enqueue } from '../lib/queue'
import { Page, Top } from './parts'

type Prep = { stats: { roundsDone: number; roundsTotal: number; incidents: number; minutes: number } | null; guards: Array<{ id: string; name: string; onDuty: boolean }> }
export type Incoming = { id: string; fromName: string | null; notes: string | null; checklist: HandoverItem[]; at: string }

const uuid = (): string => {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6]! & 0x0f) | 0x40
  b[8] = (b[8]! & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/** Kit 14: this duty's numbers, who takes over, notes, checklist → saved (or queued), then face check-out. */
export function HandoverScreen() {
  const { t, setView, endDuty, boot } = useApp()
  const [prep, setPrep] = useState<Prep | null>(null)
  const [to, setTo] = useState<string | null>(null)
  const [notes, setNotes] = useState('')
  const [items, setItems] = useState<HandoverItem[]>([])
  const [busy, setBusy] = useState(false)
  const clientId = useRef(uuid())

  useEffect(() => { void api<Prep>('/mobile/handover').then((p) => { setPrep(p); setTo(p.guards.find((g) => g.onDuty)?.id ?? null) }).catch(() => setPrep({ stats: null, guards: [] })) }, [])

  const since = boot?.duty?.in?.at ? Math.round((Date.now() - Date.parse(boot.duty.in.at)) / 60_000) : prep?.stats?.minutes ?? 0
  const hm = `${Math.floor(since / 60)}:${String(since % 60).padStart(2, '0')}`
  const go = async () => {
    setBusy(true)
    const body = { clientId: clientId.current, toId: to, ...(notes.trim() ? { notes: notes.trim() } : {}), checklist: items, at: new Date().toISOString() }
    try { await post('/mobile/handover', body) } catch (e) { if (e instanceof NetworkError) await enqueue({ kind: 'handover', queuedAt: body.at, body }) }
    setBusy(false)
    setView('home')
    void endDuty()
  }

  return (
    <Page>
      <Top onBack={() => setView('home')} title={t('handover')} />
      <div className="flex-1 space-y-3 overflow-auto px-4 pb-3">
        <div className={cx('grid grid-cols-3 gap-2 p-3 text-center', G.card)}>
          {[[t('progress'), prep?.stats ? `${prep.stats.roundsDone}/${prep.stats.roundsTotal}` : '—'], [t('incidents'), prep?.stats ? String(prep.stats.incidents) : '—'], [t('hours'), hm]].map(([k, v]) => (
            <div key={k}><div className={cx('text-xl font-extrabold', G.text)}>{v}</div><div className={cx('text-[11px]', G.muted)}>{k}</div></div>
          ))}
        </div>
        <div className={cx('text-xs font-bold', G.muted)}>{t('handingTo')}</div>
        <div className={cx('overflow-hidden', G.card)}>
          {(prep?.guards ?? []).slice(0, 6).map((g) => (
            <button className={cx('flex w-full items-center gap-3 border-b border-line px-3 py-2.5 text-left last:border-0 dark:border-white/10', to === g.id && 'bg-amber-50 dark:bg-white/10')} key={g.id} onClick={() => setTo(g.id)} type="button">
              <Avatar name={g.name} size={34} />
              <span className={cx('flex-1 text-sm font-bold', G.text)}>{g.name}</span>
              {g.onDuty ? <StatusBadge size="sm" tone="ok">{t('checkedIn')}</StatusBadge> : null}
              {to === g.id ? <CheckCircle2 className="text-amber-600" size={18} /> : null}
            </button>
          ))}
          <button className={cx('flex w-full items-center gap-3 px-3 py-2.5 text-left', to === null && 'bg-amber-50 dark:bg-white/10')} onClick={() => setTo(null)} type="button">
            <span className={cx('flex-1 text-sm font-semibold', G.muted)}>{t('handoverNobody')}</span>
            {to === null ? <CheckCircle2 className="text-amber-600" size={18} /> : null}
          </button>
        </div>
        <div className={cx('text-xs font-bold', G.muted)}>{t('notes')}</div>
        <textarea className="h-24 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-navy dark:border-white/10 dark:bg-navy-700 dark:text-white" maxLength={1000} onChange={(e) => setNotes(e.target.value)} value={notes} />
        <div className="grid grid-cols-2 gap-2">
          {HANDOVER_CHECKLIST.map((c) => {
            const on = items.includes(c)
            return (
              <button className={cx('flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-bold', on ? 'bg-ok-soft text-ok' : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-200')} key={c} onClick={() => setItems((x) => (on ? x.filter((y) => y !== c) : [...x, c]))} type="button">
                {on ? <CheckCircle2 size={14} /> : <Circle size={14} />} {t(c)}
              </button>
            )
          })}
        </div>
      </div>
      <div className="p-4"><Button disabled={busy} full icon={ScanFace} kind="primary" onClick={() => void go()} size="xl">{t('handoverAndEnd')}</Button></div>
    </Page>
  )
}

/** Shown on the next guard's home: the note left by the last shift, until read. */
export function IncomingNote({ note, onRead }: { note: Incoming; onRead: () => void }) {
  const { t } = useApp()
  return (
    <div className={cx('space-y-2 border-l-4 border-amber p-4', G.card)}>
      <div className={cx('text-xs font-bold', G.muted)}>{t('noteFrom', { name: note.fromName ?? '' })}</div>
      {note.notes ? <p className={cx('text-sm', G.text)}>{note.notes}</p> : null}
      {note.checklist.length ? <div className="flex flex-wrap gap-1.5">{note.checklist.map((c) => <span className="rounded-lg bg-ok-soft px-2 py-1 text-[11px] font-bold text-ok" key={c}>✓ {t(c)}</span>)}</div> : null}
      <Button full kind="ghost" onClick={() => { void post(`/mobile/handover/${note.id}/seen`, {}).catch(() => undefined); onRead() }} size="sm">{t('readOk')}</Button>
    </div>
  )
}
