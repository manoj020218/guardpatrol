import { useState } from 'react'
import { CalendarOff, Clock, Moon, Plus, Star, Trash2 } from 'lucide-react'
import { isOvernight, shiftError, shiftLengthMin, hhmmOf } from '@jgp/shared'
import { Button, Card, DataTable, EmptyState, Field, PageHead, StatusBadge, cx } from '@jgp/ui'
import { api, patch, post } from '../lib/api'
import { useApi } from '../lib/useApi'
import { FormError } from './FormError'
import type { Holiday, ShiftRow } from './types'

const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
type Draft = { id?: string; name: string; start: string; end: string; breakMin: number; weeklyOff: number[]; isDefault: boolean }
const blank: Draft = { name: '', start: '08:00', end: '20:00', breakMin: 0, weeklyOff: [], isDefault: false }

/** Shifts (late / early / OT are measured against them) + agency holidays. */
export function ShiftsPage() {
  const shifts = useApi<{ shifts: ShiftRow[] }>('/shifts')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState<unknown>(null)
  const list = shifts.data?.shifts ?? []
  const remove = async (s: ShiftRow) => {
    setError(null)
    try { await api(`/shifts/${s.id}`, { method: 'DELETE' }); await shifts.reload() } catch (e) { setError(e) }
  }

  return (
    <>
      <PageHead
        actions={<Button icon={Plus} kind="accent" onClick={() => setDraft({ ...blank })} size="sm">Add shift</Button>}
        sub="Late, early leave and overtime are measured against the guard's shift. Night shifts count on the day they start."
        title="Shifts"
      />
      {draft ? <ShiftForm draft={draft} onClose={() => setDraft(null)} onSaved={async () => { setDraft(null); await shifts.reload() }} /> : null}
      <div className="mb-3"><FormError error={error ?? shifts.error} /></div>
      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card pad={false}>
          {list.length === 0 ? <EmptyState icon={Clock} text="Add the shifts your guards work." title="No shifts yet" /> : (
            <DataTable
              cols={[{ key: 'n', label: 'Shift' }, { key: 't', label: 'Time' }, { key: 'b', label: 'Break', align: 'right' }, { key: 'w', label: 'Weekly off' }, { key: 'g', label: 'Guards', align: 'right' }, { key: 'x', label: '', align: 'right' }]}
              rows={list.map((s) => ({
                n: <span className="flex items-center gap-2"><b className="text-sm">{s.name}</b>{s.isDefault ? <StatusBadge size="sm" tone="info">Default</StatusBadge> : null}</span>,
                t: <span className="flex items-center gap-1.5 text-xs tabular-nums">{isOvernight(s) ? <Moon className="text-info" size={13} /> : <Clock className="text-slate-400" size={13} />}{s.start} – {s.end} <span className="text-slate-400">· {hhmmOf(shiftLengthMin(s))} h</span></span>,
                b: <span className="text-xs tabular-nums">{s.breakMin ? `${s.breakMin} min` : '—'}</span>,
                w: <span className="text-xs">{s.weeklyOff.length ? s.weeklyOff.map((d) => WEEK[d]).join(', ') : <span className="text-slate-400">By roster</span>}</span>,
                g: <span className="text-xs tabular-nums">{s.guards ?? 0}</span>,
                x: (
                  <span className="flex justify-end gap-1">
                    <Button kind="ghost" onClick={() => setDraft({ id: s.id, name: s.name, start: s.start, end: s.end, breakMin: s.breakMin, weeklyOff: s.weeklyOff, isDefault: Boolean(s.isDefault) })} size="sm">Edit</Button>
                    {!s.isDefault ? <Button icon={Trash2} kind="ghost" onClick={() => void remove(s)} size="sm" /> : null}
                  </span>
                ),
              }))}
            />
          )}
          <p className="border-t border-line px-4 py-2.5 text-[11px] text-slate-500">Guards without a shift use the default shift. Deleting a shift moves its guards to the default.</p>
        </Card>
        <Holidays />
      </div>
    </>
  )
}

function ShiftForm({ draft, onClose, onSaved }: { draft: Draft; onClose: () => void; onSaved: () => Promise<void> }) {
  const [d, setD] = useState<Draft>(draft)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const local = shiftError(d)
  const save = async () => {
    setBusy(true); setError(null)
    const { id, ...body } = d
    try { if (id) await patch(`/shifts/${id}`, body); else await post('/shifts', body); await onSaved() } catch (e) { setError(e) } finally { setBusy(false) }
  }
  const toggle = (n: number) => setD({ ...d, weeklyOff: d.weeklyOff.includes(n) ? d.weeklyOff.filter((x) => x !== n) : [...d.weeklyOff, n].sort() })
  return (
    <Card className="mb-3" title={d.id ? `Edit shift · ${draft.name}` : 'New shift'}>
      <div className="grid gap-3 md:grid-cols-4">
        <Field label="Name"><input className="input" maxLength={60} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="Night 22–06" value={d.name} /></Field>
        <Field label="Start"><input className="input" onChange={(e) => setD({ ...d, start: e.target.value })} type="time" value={d.start} /></Field>
        <Field hint={isOvernight(d) ? 'Ends next day' : undefined} label="End"><input className="input" onChange={(e) => setD({ ...d, end: e.target.value })} type="time" value={d.end} /></Field>
        <Field hint="Unpaid, taken off days of 5 h or more" label="Break (minutes)"><input className="input" max={240} min={0} onChange={(e) => setD({ ...d, breakMin: Math.max(0, Math.min(240, Number(e.target.value) || 0)) })} type="number" value={d.breakMin} /></Field>
      </div>
      <div className="mt-3">
        <div className="label mb-1.5">Weekly off</div>
        <div className="flex flex-wrap gap-1.5">
          {WEEK.map((w, i) => <button className={cx('h-8 rounded-lg px-3 text-xs font-bold', d.weeklyOff.includes(i) ? 'bg-navy text-white' : 'bg-slate-100 text-slate-600')} key={w} onClick={() => toggle(i)} type="button">{w}</button>)}
          <span className="self-center pl-2 text-[11px] text-slate-500">None = by roster (no fixed off day)</span>
        </div>
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm"><input checked={d.isDefault} disabled={Boolean(draft.isDefault)} onChange={(e) => setD({ ...d, isDefault: e.target.checked })} type="checkbox" /> <Star size={14} className="text-amber" /> Default shift for guards without one</label>
      <div className="mt-2"><FormError error={error} /></div>
      {local && d.name ? <p className="mt-1 text-xs text-bad">{local}</p> : null}
      <div className="mt-3 flex gap-2"><Button disabled={busy || Boolean(local)} onClick={() => void save()}>Save shift</Button><Button kind="ghost" onClick={onClose}>Cancel</Button></div>
    </Card>
  )
}

function Holidays() {
  const [year, setYear] = useState(new Date().getFullYear())
  const list = useApi<{ holidays: Holiday[] }>(`/holidays?year=${year}`)
  const [date, setDate] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState<unknown>(null)
  const add = async () => {
    setError(null)
    try { await post('/holidays', { date, name }); setDate(''); setName(''); await list.reload() } catch (e) { setError(e) }
  }
  const remove = async (h: Holiday) => { setError(null); try { await api(`/holidays/${h.id}`, { method: 'DELETE' }); await list.reload() } catch (e) { setError(e) } }
  return (
    <Card title="Holidays" action={<select aria-label="Year" className="input !h-8 !py-0 text-xs" onChange={(e) => setYear(Number(e.target.value))} value={year}>{[year - 1, year, year + 1].map((y) => <option key={y}>{y}</option>)}</select>}>
      <div className="flex gap-2">
        <input aria-label="Holiday date" className="input !h-9" onChange={(e) => setDate(e.target.value)} type="date" value={date} />
        <input aria-label="Holiday name" className="input !h-9 flex-1" maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Diwali" value={name} />
        <Button disabled={!date || !name.trim()} onClick={() => void add()} size="sm">Add</Button>
      </div>
      <div className="mt-2"><FormError error={error ?? list.error} /></div>
      {(list.data?.holidays ?? []).length === 0 ? <p className="mt-3 flex items-center gap-2 text-sm text-slate-500"><CalendarOff size={15} /> No holidays in {year}.</p> : (
        <div className="mt-2 divide-y divide-line">
          {list.data!.holidays.map((h) => (
            <div className="flex items-center gap-3 py-2" key={h.id}>
              <span className="w-24 text-xs font-bold tabular-nums text-navy">{new Date(`${h.date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', weekday: 'short' })}</span>
              <span className="flex-1 text-sm">{h.name}</span>
              <Button icon={Trash2} kind="ghost" onClick={() => void remove(h)} size="sm" />
            </div>
          ))}
        </div>
      )}
      <p className="mt-3 text-[11px] text-slate-500">Holidays show as H in the monthly grid. A guard who works on a holiday is present, never late.</p>
    </Card>
  )
}
