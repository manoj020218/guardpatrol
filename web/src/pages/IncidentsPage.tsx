import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Image as ImageIcon, MapPin, Mic, WifiOff, X } from 'lucide-react'
import { INCIDENT_FLOW, INCIDENT_STATUS, SEVERITIES, SEVERITY_TONE, canMove, type IncidentStatus, type Severity } from '@jgp/shared'
import { Button, Card, EmptyState, Field, MapView, PageHead, StatusBadge, Timeline, cx } from '@jgp/ui'
import { blobUrl, patch } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/useApi'
import { FormError } from './FormError'
import type { IncidentRow, Site, UserRow } from './types'

const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' })
const SEV_LABEL: Record<Severity, string> = { low: 'Low', medium: 'Medium', high: 'High', critical: 'Critical' }
const NEXT_LABEL: Partial<Record<IncidentStatus, string>> = { acknowledged: 'Acknowledge', investigating: 'Investigate', resolved: 'Mark resolved', closed: 'Close' }
const EVENT: Record<string, string> = { reported: 'Reported', note: 'Note', assigned: 'Assigned', severity: 'Severity changed', action: 'Action taken' }

/** Kit A7 · lifecycle board + detail with photos, voice, map and history (E5). Clients: read only, own sites. */
export function IncidentsPage() {
  const { me } = useAuth()
  const canManage = me?.role === 'agency_admin' || me?.role === 'supervisor'
  const [siteId, setSiteId] = useState('')
  const [days, setDays] = useState(30)
  const list = useApi<{ incidents: IncidentRow[] }>(`/incidents?days=${days}${siteId ? `&siteId=${siteId}` : ''}`)
  const sites = useApi<{ sites: Site[] }>('/sites')
  const [openId, setOpenId] = useState<string | null>(null)
  const all = list.data?.incidents ?? []
  const siteName = (id: string) => sites.data?.sites.find((s) => s.id === id)?.name ?? ''
  const openCount = all.filter((i) => i.status === 'open').length

  return (
    <>
      <PageHead
        actions={<div className="flex gap-2">
          <select aria-label="Site" className="input !h-9" onChange={(e) => setSiteId(e.target.value)} value={siteId}><option value="">All sites</option>{(sites.data?.sites ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          <select aria-label="Period" className="input !h-9" onChange={(e) => setDays(Number(e.target.value))} value={days}>{[7, 30, 90, 365].map((d) => <option key={d} value={d}>Last {d} days</option>)}</select>
        </div>}
        sub={`Open → Acknowledged → Under investigation → Resolved → Closed${openCount ? ` · ${openCount} waiting for someone to acknowledge` : ''}`}
        title="Incidents"
      />
      <div className="mb-3"><FormError error={list.error} /></div>
      {openId ? <IncidentDetail canManage={canManage} id={openId} key={openId} onChange={list.reload} onClose={() => setOpenId(null)} siteName={siteName} /> : null}
      {list.data && all.length === 0 ? <EmptyState icon={AlertTriangle} text="Guards report incidents from the phone app: category, photos, voice note and location." title="No incidents in this period" /> : (
        <div className="grid gap-3 lg:grid-cols-5">
          {INCIDENT_FLOW.map((c) => {
            const col = all.filter((i) => i.status === c)
            return (
              <div className="rounded-2xl bg-slate-100 p-2" key={c}>
                <div className="mb-2 flex items-center justify-between px-1"><StatusBadge size="sm" tone={INCIDENT_STATUS[c].tone}>{INCIDENT_STATUS[c].label}</StatusBadge><span className="text-xs font-bold text-slate-400">{col.length}</span></div>
                {col.map((i) => (
                  <button className={cx('card mb-2 block w-full p-3 text-left hover:ring-2 hover:ring-navy/20', openId === i.id && 'ring-2 ring-navy')} key={i.id} onClick={() => setOpenId(i.id)} type="button">
                    <div className="flex items-center justify-between"><span className="font-mono text-[10px] font-bold text-slate-400">{i.ref}</span><StatusBadge size="sm" tone={SEVERITY_TONE[i.severity]}>{SEV_LABEL[i.severity]}</StatusBadge></div>
                    <div className="mt-1 text-sm font-bold leading-snug">{i.title}</div>
                    {i.note ? <div className="mt-0.5 line-clamp-2 text-xs text-slate-600">{i.note}</div> : null}
                    <div className="mt-1 text-[11px] text-slate-500">{siteName(i.siteId)} · {i.guardName} · {when(i.at)}</div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      {i.media.filter((m) => m.kind === 'photo').length ? <span className="flex items-center gap-1"><ImageIcon size={12} /> {i.media.filter((m) => m.kind === 'photo').length}</span> : null}
                      {i.media.some((m) => m.kind === 'voice') ? <span className="flex items-center gap-1"><Mic size={12} /> voice</span> : null}
                      {!i.complete ? <span className="text-warn">uploading…</span> : null}
                      {i.assignedName ? <span>→ {i.assignedName}</span> : null}
                    </div>
                  </button>
                ))}
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}

function Media({ incidentId, m }: { incidentId: string; m: IncidentRow['media'][number] }) {
  const [url, setUrl] = useState<string | null>(null)
  const [big, setBig] = useState(false)
  useEffect(() => {
    let u: string | null = null
    blobUrl(`/incidents/${incidentId}/media/${m.n}`).then((x) => { u = x; setUrl(x) }).catch(() => setUrl(''))
    return () => { if (u) URL.revokeObjectURL(u) }
  }, [incidentId, m.n])
  if (m.kind === 'voice') return <div className="col-span-3 rounded-xl bg-slate-100 p-2">{url ? <audio className="w-full" controls preload="none" src={url} /> : <span className="text-xs text-slate-500">Voice note…</span>}</div>
  return (
    <>
      <button className="h-28 overflow-hidden rounded-xl bg-slate-200" onClick={() => setBig(true)} type="button">{url ? <img alt={`Photo ${m.n + 1}`} className="h-full w-full object-cover" src={url} /> : null}</button>
      {big && url ? <button className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-6" onClick={() => setBig(false)} type="button"><img alt="" className="max-h-full max-w-full rounded-xl" src={url} /></button> : null}
    </>
  )
}

function IncidentDetail({ id, canManage, siteName, onClose, onChange }: { id: string; canManage: boolean; siteName: (id: string) => string; onClose: () => void; onChange: () => Promise<void> }) {
  const d = useApi<{ incident: IncidentRow }>(`/incidents/${id}`)
  const staff = useApi<{ users: UserRow[] }>(canManage ? '/users' : null)
  const [action, setAction] = useState<string | null>(null)
  const [assignDraft, setAssignDraft] = useState<string | null>(null)
  const [sevDraft, setSevDraft] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const i = d.data?.incident
  const pins = useMemo(() => (i?.lat != null ? [{ lat: i.lat, lng: i.lng!, label: i.ref, tone: 'bad' as const, radius: i.acc ?? undefined }] : []), [i?.lat, i?.lng, i?.acc, i?.ref])
  if (!i) return <div className="mb-3"><FormError error={d.error} /></div>
  const save = async (body: Record<string, unknown>) => {
    setBusy(true); setError(null)
    try { await patch(`/incidents/${i.id}`, body); setNote(''); setAssignDraft(null); setSevDraft(null); await Promise.all([d.reload(), onChange()]) } catch (e) { setError(e) } finally { setBusy(false) }
  }
  const next = INCIDENT_FLOW.filter((s) => canMove(i.status, s) && INCIDENT_FLOW.indexOf(s) === INCIDENT_FLOW.indexOf(i.status) + 1)
  const reopen = i.status === 'resolved'
  const supervisors = (staff.data?.users ?? []).filter((u) => (u.role === 'supervisor' || u.role === 'agency_admin') && u.status === 'active')
  const act = action ?? i.action ?? ''
  const assignVal = assignDraft ?? i.assignedTo ?? ''
  const sevVal = sevDraft ?? i.severity
  /** Everything changed on this card but not saved yet; sent with whichever button is pressed. */
  const edits = {
    ...(assignVal !== (i.assignedTo ?? '') ? { assignedTo: assignVal || null } : {}),
    ...(sevVal !== i.severity ? { severity: sevVal } : {}),
    ...(act !== (i.action ?? '') ? { action: act } : {}),
    ...(note ? { note } : {}),
  }
  const dirty = Object.keys(edits).length > 0
  const dirtyCls = ' !border-amber-500 !bg-amber-50'
  return (
    <div className="mb-4 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
      <Card action={<Button icon={X} kind="ghost" onClick={onClose} size="sm" />} title={`${i.ref} · ${i.title}`}>
        <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <StatusBadge tone={INCIDENT_STATUS[i.status].tone}>{INCIDENT_STATUS[i.status].label}</StatusBadge>
          <StatusBadge tone={SEVERITY_TONE[i.severity]}>{SEV_LABEL[i.severity]}</StatusBadge>
          <span>{siteName(i.siteId)} · {i.guardName} · {when(i.at)}</span>
          {i.offline ? <span className="flex items-center gap-1 text-info"><WifiOff size={12} /> sent later (offline)</span> : null}
        </div>
        {i.note ? <p className="mb-3 rounded-xl bg-slate-50 px-3 py-2 text-sm">“{i.note}”</p> : null}
        {i.media.length ? <div className="mb-3 grid grid-cols-3 gap-2">{i.media.map((m) => <Media incidentId={i.id} key={m.n} m={m} />)}</div> : null}
        {!i.complete ? <p className="mb-3 text-xs text-warn">{i.mediaExpected - i.media.length} photo / voice note still uploading from the phone.</p> : null}
        {pins.length ? <div className="mb-3"><MapView center={[pins[0]!.lat, pins[0]!.lng]} height={180} pins={pins} zoom={17} /><p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500"><MapPin size={11} /> {i.lat!.toFixed(5)}, {i.lng!.toFixed(5)} · ±{Math.round(i.acc ?? 0)} m</p></div> : null}
        {canManage ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Assign to"><select className={'input' + (assignVal !== (i.assignedTo ?? '') ? dirtyCls : '')} disabled={busy || i.status === 'closed'} onChange={(e) => setAssignDraft(e.target.value)} value={assignVal}><option value="">— Nobody —</option>{supervisors.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}{i.assignedTo && !supervisors.some((u) => u.id === i.assignedTo) ? <option value={i.assignedTo}>{i.assignedName}</option> : null}</select></Field>
              <Field label="Severity"><select className={'input' + (sevVal !== i.severity ? dirtyCls : '')} disabled={busy || i.status === 'closed'} onChange={(e) => setSevDraft(e.target.value)} value={sevVal}>{SEVERITIES.map((s) => <option key={s} value={s}>{SEV_LABEL[s]}</option>)}</select></Field>
            </div>
            <Field hint="Needed before resolving" label="Corrective action"><textarea className="input mt-0 h-20 py-2" disabled={i.status === 'closed'} maxLength={1000} onChange={(e) => setAction(e.target.value)} placeholder="e.g. Lock replaced with heavy-duty padlock; maintenance informed." value={act} /></Field>
            <Field label="Note for the history (optional)"><input className="input" disabled={i.status === 'closed'} maxLength={500} onChange={(e) => setNote(e.target.value)} value={note} /></Field>
            <div className="mt-2"><FormError error={error} /></div>
            {i.status !== 'closed' ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {dirty ? <Button disabled={busy} kind="primary" onClick={() => void save(edits)}>{busy ? 'Saving…' : 'Save changes'}</Button> : null}
                {dirty ? <Button disabled={busy} kind="ghost" onClick={() => { setAssignDraft(null); setSevDraft(null); setAction(null); setNote('') }}>Undo</Button> : null}
                {reopen ? <Button disabled={busy} kind="ghost" onClick={() => void save({ ...edits, status: 'investigating' })}>Reopen</Button> : null}
                {next.map((s) => <Button disabled={busy} key={s} kind={dirty ? 'ghost' : 'primary'} onClick={() => void save({ ...edits, status: s })}>{NEXT_LABEL[s]}</Button>)}
                {i.status !== 'resolved' && !next.includes('resolved') ? <Button disabled={busy} kind="ghost" onClick={() => void save({ ...edits, status: 'resolved' })}>Mark resolved</Button> : null}
                {dirty ? <p className="w-full text-xs text-amber-700">Unsaved changes — press Save changes.</p> : null}
              </div>
            ) : <p className="mt-2 text-xs text-slate-500">Closed incidents cannot be changed.</p>}
          </>
        ) : i.action ? <p className="text-sm"><b>Action taken:</b> {i.action}</p> : null}
      </Card>
      <Card title="History">
        <Timeline items={(i.history ?? []).map((h) => ({
          title: h.kind === 'reported' ? 'Reported' : h.status ? INCIDENT_STATUS[h.status].label : EVENT[h.kind] ?? h.kind,
          time: when(h.at),
          by: h.byName ?? undefined,
          note: h.note ?? undefined,
          tone: h.kind === 'reported' ? 'bad' : h.status ? INCIDENT_STATUS[h.status].tone : 'idle',
        }))} />
      </Card>
    </div>
  )
}
