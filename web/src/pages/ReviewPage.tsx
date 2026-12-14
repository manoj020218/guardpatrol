import { useState } from 'react'
import { Check, ShieldAlert, ShieldCheck, Smartphone, Timer, X } from 'lucide-react'
import { REASON } from '@jgp/shared'
import { Button, Card, DataTable, EmptyState, PageHead, StatusBadge, cx } from '@jgp/ui'
import { post } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/useApi'
import { FormError } from './FormError'
import type { Site } from './types'

export type FlagRow = {
  id: string; kind: 'scan' | 'duty' | 'round' | 'device' | 'face'; refId: string; siteId: string | null; guardId: string | null; guardName: string | null
  codes: string[]; detail: string | null; at: string; status: 'open' | 'accepted' | 'rejected'; decidedByName: string | null; decidedAt: string | null; note: string | null
  evidence: { acc?: number; distanceM?: number; mock?: boolean; offline?: boolean; phoneAt?: string; deviceModel?: string; prevModel?: string; faceScore?: number; checkpoint?: string; round?: string }
}

const KIND: Record<FlagRow['kind'], string> = { scan: 'Checkpoint scan', duty: 'Check-in / out', round: 'Round', device: 'New phone', face: 'Face check' }
const when = (s: string) => new Date(s).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
const tag = (id: string) => `SA-${id.slice(-4).toUpperCase()}`

/** Kit A8 + S3: suspicious activity — signals, not verdicts; every decision needs a note and is audited. */
export function ReviewPage() {
  const { me } = useAuth()
  const [tab, setTab] = useState<'open' | 'decided'>('open')
  const list = useApi<{ open: number; flags: FlagRow[] }>(`/reviews?status=${tab}`)
  const sites = useApi<{ sites: Site[] }>('/sites')
  const siteName = (id: string | null) => (id ? sites.data?.sites.find((s) => s.id === id)?.name ?? '' : '')
  const [deciding, setDeciding] = useState<{ f: FlagRow; decision: 'accept' | 'reject' } | null>(null)
  const [note, setNote] = useState('')
  const [err, setErr] = useState<unknown>(null)
  const [saving, setSaving] = useState(false)
  const rows = list.data?.flags ?? []

  const decide = async () => {
    if (!deciding) return
    setSaving(true); setErr(null)
    try {
      await post(`/reviews/${deciding.f.id}/decide`, { decision: deciding.decision, note })
      setDeciding(null); setNote(''); await list.reload()
    } catch (e) { setErr(e) } finally { setSaving(false) }
  }
  const acceptLabel = (f: FlagRow) => (f.kind === 'device' ? 'Approve phone' : f.kind === 'scan' && f.codes.some((c) => c === 'GPS_WEAK' || c === 'GPS_OUT_OF_RANGE') ? 'Accept scan' : 'Accept')
  const canDecide = (f: FlagRow) => f.kind !== 'device' || me?.role === 'agency_admin'

  return (
    <>
      <PageHead
        actions={<div className="flex gap-1">{(['open', 'decided'] as const).map((t) => <Button key={t} kind={tab === t ? 'primary' : 'ghost'} onClick={() => setTab(t)} size="sm">{t === 'open' ? `To review${list.data && tab === 'open' ? ` (${list.data.open})` : ''}` : 'Decided'}</Button>)}</div>}
        sub="Signals, not verdicts: a supervisor decides each one with a note"
        title="Suspicious activity"
      />
      <div className="mb-3"><FormError error={list.error} /></div>

      {deciding ? (
        <Card className="mb-4" title={`${deciding.decision === 'accept' ? acceptLabel(deciding.f) : 'Not valid'} · ${tag(deciding.f.id)} · ${deciding.f.guardName ?? ''}`}>
          <div className="mb-2 flex flex-wrap gap-1">{deciding.f.codes.map((c) => <StatusBadge key={c} size="sm" tone="review">{c}</StatusBadge>)}</div>
          {deciding.f.detail ? <p className="mb-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">{deciding.f.detail}</p> : null}
          <textarea autoFocus className="input h-20 py-2" maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Decision note (required, saved in audit log)" value={note} />
          <FormError error={err} />
          <div className="mt-3 flex justify-end gap-2">
            <Button kind="ghost" onClick={() => { setDeciding(null); setNote(''); setErr(null) }}>Cancel</Button>
            <Button disabled={saving || note.trim().length < 3} icon={deciding.decision === 'accept' ? Check : X} kind={deciding.decision === 'accept' ? 'success' : 'danger'} onClick={() => void decide()}>{deciding.decision === 'accept' ? acceptLabel(deciding.f) : 'Not valid'}</Button>
          </div>
        </Card>
      ) : null}

      {list.data && rows.length === 0 ? (
        <EmptyState icon={ShieldCheck} text={tab === 'open' ? 'Fake location, far or weak GPS, fast rounds, changed phone clock, new phones and failed face checks appear here.' : 'Decisions with their notes appear here.'} title={tab === 'open' ? 'Nothing to review' : 'No decisions yet'} />
      ) : (
        <Card pad={false}>
          <DataTable
            cols={[{ key: 'id', label: 'ID', w: '70px' }, { key: 'who', label: 'Guard · site' }, { key: 'why', label: 'Reasons' }, { key: 'gps', label: 'Evidence', align: 'right' }, { key: 'act', label: '', align: 'right' }]}
            rows={rows.map((f) => ({
              id: <span className="whitespace-nowrap font-mono text-xs font-bold">{tag(f.id)}</span>,
              who: <span><b className="block">{f.guardName ?? '—'}</b><span className="text-xs text-slate-500">{siteName(f.siteId)} · {when(f.at)}</span><span className="block text-[11px] text-slate-400">{KIND[f.kind]}</span></span>,
              why: (
                <span className="block max-w-md">
                  <span className="flex flex-wrap gap-1">{f.codes.map((c) => <StatusBadge key={c} size="sm" tone="review">{c}</StatusBadge>)}</span>
                  <span className="mt-1 block text-xs text-slate-500">{f.codes.map((c) => REASON[c] ?? c).join(' · ')}</span>
                  {f.detail ? <span className="mt-1 block text-xs text-slate-600">{f.detail}</span> : null}
                  {f.status !== 'open' ? <span className={cx('mt-1 block text-xs font-semibold', f.status === 'accepted' ? 'text-ok' : 'text-bad')}>{f.status === 'accepted' ? 'Accepted' : 'Not valid'} by {f.decidedByName} · {f.decidedAt ? when(f.decidedAt) : ''} — “{f.note}”</span> : null}
                </span>
              ),
              gps: <Evidence f={f} />,
              act: f.status === 'open' && canDecide(f)
                ? <span className="flex justify-end gap-1"><Button kind="ghost" onClick={() => { setDeciding({ f, decision: 'reject' }); setNote('') }} size="sm">Not valid</Button><Button kind="success" onClick={() => { setDeciding({ f, decision: 'accept' }); setNote('') }} size="sm">{acceptLabel(f)}</Button></span>
                : f.status === 'open' ? <span className="text-xs text-slate-400">Agency admin decides</span> : null,
            }))}
          />
        </Card>
      )}

      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {([['Mock location apps', 'Blocked, scan refused', ShieldAlert], ['Device binding', 'One phone per guard; change needs admin', Smartphone], ['Phone clock check', 'Server time used; > 2 min difference flagged', Timer]] as const).map(([t, s, Icon]) => (
          <Card key={t}><div className="flex items-center gap-3"><Icon className="text-navy" size={20} /><div><b className="text-sm">{t}</b><div className="text-xs text-slate-500">{s}</div></div><span className="ml-auto"><StatusBadge size="sm" tone="ok">On</StatusBadge></span></div></Card>
        ))}
      </div>
    </>
  )
}

function Evidence({ f }: { f: FlagRow }) {
  const e = f.evidence ?? {}
  const lines: string[] = []
  if (e.acc != null) lines.push(`±${e.acc} m`)
  if (e.distanceM != null) lines.push(`${e.distanceM} m away`)
  if (e.mock) lines.push('fake location on')
  if (e.offline) lines.push('sent later (offline)')
  if (f.codes.includes('TIME_CHANGED') && e.phoneAt) lines.push(`phone clock ${new Date(e.phoneAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })}`)
  if (e.faceScore != null && f.kind === 'face') lines.push(`face ${e.faceScore} %`)
  if (e.deviceModel) lines.push(`${e.deviceModel}${e.prevModel ? ` (was ${e.prevModel})` : ''}`)
  return <span className="text-xs">{lines.map((l) => <span className="block" key={l}>{l}</span>)}</span>
}
