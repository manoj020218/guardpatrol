import { useState } from 'react'
import { Mail, Send, Trash2 } from 'lucide-react'
import { Button, Card, Field, StatusBadge, Toggle } from '@jgp/ui'
import { api, patch, post } from '../lib/api'
import { useApi } from '../lib/useApi'
import { FormError } from './FormError'
import type { Site } from './types'

type Schedule = { id: string; reportKey: string; siteId: string | null; recipients: string[]; frequency: 'weekly' | 'monthly'; weekday: number; hour: number; active: boolean; lastSentAt: string | null; lastError: string | null }
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** Kit A9 "Email every Monday": report PDF mailed to clients / managers on a schedule. */
export function Schedules({ defs, sites }: { defs: Array<{ key: string; title: string; period: string }>; sites: Site[] }) {
  const list = useApi<{ mailReady: boolean; schedules: Schedule[] }>('/report-schedules')
  const usable = defs.filter((d) => d.period !== 'day')
  const [f, setF] = useState({ reportKey: 'site_patrol', siteId: '', recipients: '', frequency: 'weekly' as 'weekly' | 'monthly', weekday: 1, hour: 8 })
  const [err, setErr] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const monthly = usable.find((d) => d.key === f.reportKey)?.period === 'month'
  const title = (k: string) => defs.find((d) => d.key === k)?.title ?? k
  const siteName = (id: string | null) => (id ? sites.find((s) => s.id === id)?.name ?? '' : 'All sites')

  const add = async () => {
    setBusy(true); setErr(null)
    try {
      await post('/report-schedules', { reportKey: f.reportKey, siteId: f.siteId || null, recipients: f.recipients.split(/[,;\s]+/).filter(Boolean), frequency: monthly ? 'monthly' : f.frequency, weekday: f.weekday, hour: f.hour })
      setF({ ...f, recipients: '' }); await list.reload()
    } catch (e) { setErr(e) } finally { setBusy(false) }
  }
  const act = async (fn: () => Promise<unknown>) => { setErr(null); try { await fn(); await list.reload() } catch (e) { setErr(e) } }

  return (
    <Card className="mb-4" title="Scheduled emails">
      {list.data && !list.data.mailReady ? <p className="mb-3 rounded-xl bg-warn-soft px-3 py-2 text-xs text-warn">Email sending is not set up on the server yet — schedules are saved and start as soon as it is.</p> : null}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Field label="Report"><select className="input" onChange={(e) => setF({ ...f, reportKey: e.target.value })} value={f.reportKey}>{usable.map((d) => <option key={d.key} value={d.key}>{d.title}</option>)}</select></Field>
        <Field label="Site"><select className="input" onChange={(e) => setF({ ...f, siteId: e.target.value })} value={f.siteId}><option value="">All sites</option>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
        <Field label="When">{monthly ? <input className="input" disabled value="1st of each month" /> : <select className="input" onChange={(e) => setF({ ...f, weekday: Number(e.target.value), frequency: 'weekly' })} value={f.weekday}>{DAYS.map((d, i) => <option key={d} value={i}>Every {d}</option>)}</select>}</Field>
        <Field label="At"><select className="input" onChange={(e) => setF({ ...f, hour: Number(e.target.value) })} value={f.hour}>{[6, 7, 8, 9, 10, 12, 18].map((h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}</select></Field>
        <div className="col-span-2"><Field hint="Up to 10, separated by commas" label="Email to"><input className="input" onChange={(e) => setF({ ...f, recipients: e.target.value })} placeholder="gm@client.com, ops@client.com" value={f.recipients} /></Field></div>
      </div>
      <div className="mt-3 flex items-center gap-3"><Button disabled={busy || !f.recipients.trim()} icon={Mail} kind="primary" onClick={() => void add()} size="sm">Add schedule</Button><span className="text-xs text-slate-500">Weekly reports cover the 7 days before the send day; monthly ones the previous month. PDF attached.</span></div>
      <div className="mt-2"><FormError error={err ?? list.error} /></div>
      {(list.data?.schedules ?? []).length ? (
        <div className="mt-3 divide-y divide-line border-t border-line">
          {list.data!.schedules.map((s) => (
            <div className="flex flex-wrap items-center gap-3 py-2.5 text-sm" key={s.id}>
              <div className="min-w-[220px] flex-1"><b>{title(s.reportKey)}</b> · {siteName(s.siteId)}<div className="text-xs text-slate-500">{s.frequency === 'monthly' ? '1st of each month' : `Every ${DAYS[s.weekday]}`} {String(s.hour).padStart(2, '0')}:00 → {s.recipients.join(', ')}</div></div>
              {s.lastError ? <StatusBadge size="sm" tone="bad">{s.lastError}</StatusBadge> : s.lastSentAt ? <StatusBadge size="sm" tone="ok">Sent {new Date(s.lastSentAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</StatusBadge> : <StatusBadge size="sm" tone="idle">Not sent yet</StatusBadge>}
              <Toggle on={s.active} onChange={(on: boolean) => void act(() => patch(`/report-schedules/${s.id}`, { active: on }))} />
              <Button icon={Send} kind="ghost" onClick={() => void act(() => post(`/report-schedules/${s.id}/send`, {}))} size="sm">Send now</Button>
              <Button icon={Trash2} kind="ghost" onClick={() => void act(() => api(`/report-schedules/${s.id}`, { method: 'DELETE' }))} size="sm">Remove</Button>
            </div>
          ))}
        </div>
      ) : null}
    </Card>
  )
}
