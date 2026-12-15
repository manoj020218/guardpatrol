import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowDown, ArrowUp, CheckCircle2, MapPin, Moon, Plus, Route as RouteIcon, Trash2, X } from 'lucide-react'
import { DEFAULT_SCHEDULE, scheduleError, type RouteSchedule } from '@jgp/shared'
import { Button, Card, EmptyState, Field, PageHead, StatusBadge, Tabs, Toggle, cx } from '@jgp/ui'
import { api, patch, post } from '../lib/api'
import { useApi } from '../lib/useApi'
import { FormError } from './FormError'
import { NextStep } from './SetupGuide'
import { useSitePick } from './CheckpointsPage'
import type { CheckpointRow, RouteRow } from './types'

const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
type Draft = { id?: string; name: string; ordered: boolean; stops: Array<{ checkpointId: string; mandatory: boolean }>; schedule: RouteSchedule }
const hm = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' })

/** Kit A4 · route (checkpoints in order) + schedule (rounds per shift). */
export function RoutesPage() {
  const nav = useNavigate()
  const { site, siteId, select, sites, loading } = useSitePick()
  const routes = useApi<{ routes: RouteRow[] }>(siteId ? `/routes?siteId=${siteId}` : null)
  const cps = useApi<{ checkpoints: CheckpointRow[] }>(siteId ? `/checkpoints?siteId=${siteId}` : null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const list = routes.data?.routes ?? []
  const points = cps.data?.checkpoints ?? []
  useEffect(() => { setDraft(null) }, [siteId])
  const open = (r: RouteRow) => setDraft({ id: r.id, name: r.name, ordered: r.ordered, stops: r.stops, schedule: { ...DEFAULT_SCHEDULE, ...r.schedule } })
  if (!loading && sites.length === 0) return <><PageHead title="Routes & schedule" /><EmptyState action={<Button icon={Plus} kind="accent" onClick={() => nav('/sites/new')}>Add a site first</Button>} icon={MapPin} text="Routes belong to a site. Add the site and its checkpoints, then come back here." title="No sites yet" /></>
  return (
    <>
      <PageHead
        actions={<div className="flex gap-2">{select}<Button disabled={!points.length} icon={Plus} kind="accent" onClick={() => setDraft({ name: '', ordered: true, stops: points.map((c) => ({ checkpointId: c.id, mandatory: true })), schedule: { ...DEFAULT_SCHEDULE } })} size="sm">New route</Button></div>}
        sub={site ? `${site.name} · any guard on duty at this site can walk its rounds` : ' '}
        title="Routes & schedule"
      />
      <FormError error={routes.error ?? cps.error} />
      {!points.length && cps.data ? <EmptyState action={<Button icon={Plus} kind="accent" onClick={() => nav('/checkpoints')}>Add checkpoints first</Button>} icon={RouteIcon} text="A route is a list of checkpoints. Add them for this site and print the QR labels, then come back here." title="No checkpoints yet" /> : null}
      <div className="grid gap-4 xl:grid-cols-[280px_1fr]">
        <Card pad={false} title="Routes">
          {list.length === 0 ? <p className="px-4 pb-4 text-sm text-slate-500">No routes at this site.</p> : list.map((r) => (
            <button className={cx('flex w-full items-center gap-3 border-t border-line px-4 py-3 text-left hover:bg-slate-50', draft?.id === r.id && 'bg-navy-50')} key={r.id} onClick={() => open(r)} type="button">
              <RouteIcon className="text-slate-400" size={16} />
              <span className="flex-1"><b className="block text-sm">{r.name}</b><span className="text-xs text-slate-500">{r.stops.length} checkpoints · {r.schedule.start}–{r.schedule.end} · {r.schedule.everyMin ? `every ${r.schedule.everyMin} min` : `${r.schedule.times.length} times`}</span></span>
            </button>
          ))}
        </Card>
        {draft && site ? <RouteEditor draft={draft} key={draft.id ?? 'new'} onClose={() => setDraft(null)} onSaved={async (r) => { await routes.reload(); if (r) open(r); else setDraft(null) }} points={points} siteId={site.id} /> : list.length ? <p className="self-center text-sm text-slate-500">Choose a route to edit it.</p> : null}
      </div>
      <NextStep after="route" refresh={list.length} />
    </>
  )
}

function RouteEditor({ draft, points, siteId, onClose, onSaved }: { draft: Draft; points: CheckpointRow[]; siteId: string; onClose: () => void; onSaved: (r: RouteRow | null) => Promise<void> }) {
  const [d, setD] = useState(draft)
  const [preview, setPreview] = useState<{ date: string; rounds: Array<{ dueAt: string; random: boolean }> } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const s = d.schedule
  const setS = (p: Partial<RouteSchedule>) => setD({ ...d, schedule: { ...s, ...p } })
  const bad = scheduleError(s)
  const name = (id: string) => points.find((c) => c.id === id)
  const unused = points.filter((c) => !d.stops.some((x) => x.checkpointId === c.id))
  const move = (i: number, by: number) => { const st = [...d.stops]; const [x] = st.splice(i, 1); st.splice(i + by, 0, x!); setD({ ...d, stops: st }) }
  useEffect(() => {
    if (bad) { setPreview(null); return }
    const t = setTimeout(() => { post<{ date: string; rounds: Array<{ dueAt: string; random: boolean }> }>('/routes/preview', { siteId, schedule: s, seed: d.id ?? 'new' }).then(setPreview).catch(() => setPreview(null)) }, 400)
    return () => clearTimeout(t)
  }, [JSON.stringify(s), siteId, bad, d.id])
  const save = async () => {
    setBusy(true); setError(null)
    const body = { name: d.name, ordered: d.ordered, stops: d.stops, schedule: s }
    try {
      const r = d.id ? await patch<{ route: RouteRow }>(`/routes/${d.id}`, body) : await post<{ route: RouteRow }>('/routes', { siteId, ...body })
      await onSaved(r.route)
    } catch (e) { setError(e) } finally { setBusy(false) }
  }
  const remove = async () => { setError(null); try { await api(`/routes/${d.id}`, { method: 'DELETE' }); await onSaved(null) } catch (e) { setError(e) } }
  const overnight = s.end <= s.start
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Route name" className="input !h-10 max-w-xs text-base font-bold" maxLength={80} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="Night Round A" value={d.name} />
        <span className="flex-1" />
        {d.id ? <Button icon={Trash2} kind="ghost" onClick={() => void remove()} size="sm">Delete</Button> : null}
        <Button icon={X} kind="ghost" onClick={onClose} size="sm">Close</Button>
        <Button disabled={busy || Boolean(bad) || d.name.trim().length < 2 || !d.stops.length} icon={CheckCircle2} kind="accent" onClick={() => void save()} size="sm">Save route</Button>
      </div>
      <FormError error={error} />
      <div className="grid gap-4 2xl:grid-cols-2">
        <Card action={<Tabs onChange={(v) => setD({ ...d, ordered: v === 'fixed' })} options={[{ value: 'fixed', label: 'Fixed order' }, { value: 'any', label: 'Any order' }]} value={d.ordered ? 'fixed' : 'any'} />} pad={false} title="Checkpoints in this route">
          {d.stops.map((st, i) => {
            const c = name(st.checkpointId)
            return (
              <div className="flex items-center gap-2 border-b border-line px-4 py-2 last:border-0" key={st.checkpointId}>
                <span className="grid h-7 w-7 place-items-center rounded-full bg-navy text-xs font-bold text-white">{d.ordered ? i + 1 : '•'}</span>
                <span className="flex-1 text-sm"><b>{c?.name ?? 'Removed checkpoint'}</b> <span className="font-mono text-[11px] text-slate-400">{c?.code}</span>{c?.critical ? <StatusBadge size="sm" tone="bad">Critical</StatusBadge> : null}</span>
                <button className="p-1 text-slate-400 hover:text-navy disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} title="Up" type="button"><ArrowUp size={15} /></button>
                <button className="p-1 text-slate-400 hover:text-navy disabled:opacity-30" disabled={i === d.stops.length - 1} onClick={() => move(i, 1)} title="Down" type="button"><ArrowDown size={15} /></button>
                <span className="text-[11px] text-slate-500">Mandatory</span>
                <Toggle label="Mandatory" on={st.mandatory} onChange={(v) => setD({ ...d, stops: d.stops.map((x, j) => (j === i ? { ...x, mandatory: v } : x)) })} />
                <button className="p-1 text-slate-400 hover:text-bad" onClick={() => setD({ ...d, stops: d.stops.filter((_, j) => j !== i) })} title="Remove" type="button"><X size={15} /></button>
              </div>
            )
          })}
          {unused.length ? (
            <div className="flex items-center gap-2 border-t border-line px-4 py-2.5">
              <select aria-label="Add checkpoint" className="input !h-8 flex-1 !py-0 text-xs" onChange={(e) => { if (e.target.value) setD({ ...d, stops: [...d.stops, { checkpointId: e.target.value, mandatory: true }] }) }} value="">
                <option value="">+ Add checkpoint…</option>
                {unused.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}
              </select>
            </div>
          ) : null}
        </Card>
        <div className="space-y-4">
          <Card title="Schedule">
            <div className="grid grid-cols-2 gap-3">
              <Field hint={overnight ? 'Ends next day' : undefined} label="Shift window"><div className="flex items-center gap-1"><input className="input" onChange={(e) => setS({ start: e.target.value })} type="time" value={s.start} /><span>→</span><input className="input" onChange={(e) => setS({ end: e.target.value })} type="time" value={s.end} /></div></Field>
              <Field label="Repeat every">
                <select className="input" onChange={(e) => setS(e.target.value === 'custom' ? { everyMin: null, times: s.times.length ? s.times : [s.start] } : { everyMin: Number(e.target.value) })} value={s.everyMin ?? 'custom'}>
                  {[30, 45, 60, 90, 120, 180, 240].map((m) => <option key={m} value={m}>{m < 60 || m % 60 ? `${m} minutes` : `${m / 60} hour${m > 60 ? 's' : ''}`}</option>)}
                  <option value="custom">Custom times</option>
                </select>
              </Field>
              {s.everyMin == null ? <Field hint="Comma separated, e.g. 22:30, 01:00, 04:15" label="Round times"><input className="input" defaultValue={s.times.join(', ')} onBlur={(e) => setS({ times: e.target.value.split(/[,\s]+/).filter(Boolean) })} /></Field> : null}
              <Field hint="Start this early / late without being late" label="Grace (min)"><input className="input" max={120} min={0} onChange={(e) => setS({ graceMin: Number(e.target.value) || 0 })} type="number" value={s.graceMin} /></Field>
              <Field hint="Faster = flagged · slower = partial" label="Round duration min / max (min)"><div className="flex items-center gap-1"><input className="input" min={0} onChange={(e) => setS({ minMin: Number(e.target.value) || 0 })} type="number" value={s.minMin} /><span>/</span><input className="input" min={5} onChange={(e) => setS({ maxMin: Number(e.target.value) || 5 })} type="number" value={s.maxMin} /></div></Field>
              <Field hint="Times hidden from guards until they start" label="Random extra rounds"><input className="input" max={6} min={0} onChange={(e) => setS({ randomExtra: Number(e.target.value) || 0 })} type="number" value={s.randomExtra} /></Field>
            </div>
            <div className="mt-3">
              <div className="label mb-1.5">Days (by start day)</div>
              <div className="flex flex-wrap gap-1.5">{WEEK.map((w, i) => <button className={cx('h-8 rounded-lg px-3 text-xs font-bold', s.days.includes(i) ? 'bg-navy text-white' : 'bg-slate-100 text-slate-600')} key={w} onClick={() => setS({ days: s.days.includes(i) ? s.days.filter((x) => x !== i) : [...s.days, i].sort() })} type="button">{w}</button>)}<span className="self-center pl-1 text-[11px] text-slate-500">{s.days.length ? '' : 'Every day'}</span></div>
            </div>
            {bad ? <p className="mt-2 text-xs text-bad">{bad}</p> : null}
          </Card>
          <Card title={`Generated rounds${preview ? ` · ${new Date(`${preview.date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : ''}`}>
            {preview ? (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {preview.rounds.map((r) => <span className={cx('rounded-lg px-2.5 py-1 text-xs font-bold', r.random ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600')} key={r.dueAt}>{hm(r.dueAt)}{r.random ? ' · random' : ''}</span>)}
                </div>
                <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">{overnight ? <><Moon size={13} /> Crosses midnight: all rounds belong to the night shift that starts on this date.</> : `${preview.rounds.length} rounds a day.`}</p>
              </>
            ) : <p className="text-sm text-slate-500">—</p>}
          </Card>
        </div>
      </div>
    </div>
  )
}
