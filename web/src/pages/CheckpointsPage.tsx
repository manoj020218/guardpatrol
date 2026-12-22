import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Ban, Download, MapPin, Pencil, Plus, Printer, QrCode, RefreshCw, Share2, Trash2, X } from 'lucide-react'
import { Button, Card, DataTable, EmptyState, Field, MapView, PageHead, StatusBadge, type MapPin as Pin } from '@jgp/ui'
import { api, patch, post } from '../lib/api'
import { useAuth } from '../lib/auth'
import { canShareFile, labelsPdf, saveBlob, shareFile } from '../lib/labels'
import { useApi } from '../lib/useApi'
import { FormError } from './FormError'
import { NextStep } from './SetupGuide'
import type { CheckpointRow, Site } from './types'

export function useSitePick() {
  const sites = useApi<{ sites: Site[] }>('/sites')
  const list = sites.data?.sites ?? []
  const [siteId, setSiteId] = useState(() => { try { return localStorage.getItem('jgp.site') ?? '' } catch { return '' } })
  useEffect(() => { if (list.length && !list.some((s) => s.id === siteId)) setSiteId(list[0]!.id) }, [list, siteId])
  useEffect(() => { try { if (siteId) localStorage.setItem('jgp.site', siteId) } catch { /* private mode */ } }, [siteId])
  const select = <select aria-label="Site" className="input !h-9 !w-auto" onChange={(e) => setSiteId(e.target.value)} value={siteId}>{list.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
  return { sites: list, site: list.find((s) => s.id === siteId) ?? null, siteId, setSiteId, select, loading: sites.loading }
}

type Draft = { id?: string; code: string; name: string; lat: number; lng: number; radiusM: number; critical: boolean; indoor: boolean }

/** Kit A3 · checkpoints of a site + QR labels (print, replace, revoke). */
export function CheckpointsPage() {
  const { agencyName } = useAuth()
  const nav = useNavigate()
  const { site, siteId, select, sites, loading } = useSitePick()
  const list = useApi<{ checkpoints: CheckpointRow[]; used: number; limit: number }>(siteId ? `/checkpoints?siteId=${siteId}` : null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  /** Phones: the PDF waits here so the Share tap is a fresh tap (share sheets need one). */
  const [ready, setReady] = useState<{ blob: Blob; name: string; count: number } | null>(null)
  const cps = list.data?.checkpoints ?? []
  const pins = useMemo<Pin[]>(() => cps.map((c, i) => ({ lat: c.lat, lng: c.lng, label: `${c.code} · ${c.name}`, tone: c.revoked ? 'idle' : c.critical ? 'bad' : 'brand', radius: c.radiusM, number: i + 1 })), [cps])
  const act = async (fn: () => Promise<unknown>) => { setError(null); try { await fn(); await list.reload() } catch (e) { setError(e) } }
  const print = async (which: CheckpointRow[], name: string) => {
    if (!site) return
    setBusy(true); setError(null)
    setReady(null)
    try {
      const labels = which.filter((c) => c.token && !c.revoked).map((c) => ({ code: c.code, name: c.name, token: c.token!, site: site.name, version: c.version }))
      const blob = await labelsPdf(labels, agencyName || 'Security agency')
      if (canShareFile(blob, name)) setReady({ blob, name, count: labels.length })
      else saveBlob(blob, name)
    } catch (e) { setError(e) } finally { setBusy(false) }
  }
  const nextCode = () => {
    const prefix = (site?.name ?? 'CP').replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || 'CP'
    for (let n = cps.length + 1; ; n++) { const c = `${prefix}-${String(n).padStart(2, '0')}`; if (!cps.some((x) => x.code === c)) return c }
  }

  if (!loading && sites.length === 0) return <><PageHead title="Checkpoints" /><EmptyState action={<Button icon={Plus} kind="accent" onClick={() => nav('/sites/new')}>Add a site first</Button>} icon={MapPin} text="Checkpoints belong to a site. Add the site, then come back here." title="No sites yet" /></>
  return (
    <>
      <PageHead
        actions={<div className="flex flex-wrap gap-2">{select}<Button disabled={busy || !cps.length} icon={Printer} kind="ghost" onClick={() => void print(cps, `labels-${site?.name ?? 'site'}.pdf`)} size="sm">Print all labels (PDF)</Button><Button icon={Plus} kind="accent" onClick={() => site && setDraft({ code: nextCode(), name: '', lat: site.lat, lng: site.lng, radiusM: 25, critical: false, indoor: false })} size="sm">Add checkpoint</Button></div>}
        sub={list.data ? `${list.data.used} of ${list.data.limit} checkpoints used (plan limit) · QR holds only a random token — no names or site data` : ' '}
        title="Checkpoints"
      />
      {draft && site ? <CheckpointForm draft={draft} key={draft.id ?? 'new'} onClose={() => setDraft(null)} onSaved={async () => { setDraft(null); await list.reload() }} pins={pins} site={site} /> : null}
      <div className="mb-3"><FormError error={error ?? list.error} /></div>
      {ready ? (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white p-3" role="status">
          <div className="min-w-0 flex-1 text-sm"><b>Labels ready</b> · {ready.count} label{ready.count === 1 ? '' : 's'} · {ready.name}<div className="text-xs text-slate-500">Share to WhatsApp, email or a printer app, or save it on this phone.</div></div>
          <Button icon={Share2} kind="accent" onClick={() => void shareFile(ready.blob, ready.name, `QR labels · ${site?.name ?? ''}`).catch((e) => setError(e))} size="sm">Share</Button>
          <Button icon={Download} kind="ghost" onClick={() => saveBlob(ready.blob, ready.name)} size="sm">Download</Button>
          <button aria-label="Close" className="p-1 text-slate-400" onClick={() => setReady(null)} type="button"><X size={16} /></button>
        </div>
      ) : null}
      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Card pad={false}>
          {cps.length === 0 ? <EmptyState icon={QrCode} text="Add a checkpoint for each place guards must visit, then print the labels." title="No checkpoints at this site" /> : (
            <DataTable
              cols={[{ key: 'code', label: 'Code', w: '90px' }, { key: 'name', label: 'Checkpoint' }, { key: 'radius', label: 'Radius', align: 'right' }, { key: 'tags', label: 'Type' }, { key: 'qr', label: 'QR label' }, { key: 'act', label: '', align: 'right' }]}
              rows={cps.map((c) => ({
                code: <span className="font-mono text-xs font-bold">{c.code}</span>,
                name: <span className="text-sm font-semibold">{c.name}</span>,
                radius: <span className="text-xs tabular-nums">{c.radiusM} m</span>,
                tags: <span className="flex gap-1">{c.critical ? <StatusBadge size="sm" tone="bad">Critical</StatusBadge> : null}{c.indoor ? <StatusBadge size="sm" tone="info">Indoor</StatusBadge> : null}{!c.critical && !c.indoor ? <span className="text-xs text-slate-400">Standard</span> : null}</span>,
                qr: c.revoked ? <StatusBadge size="sm" tone="bad">Revoked</StatusBadge> : c.replacedAt ? <StatusBadge size="sm" tone="warn">Replaced {new Date(c.replacedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} · v{c.version}</StatusBadge> : <StatusBadge size="sm" tone="ok">Active · v{c.version}</StatusBadge>,
                act: (
                  <span className="flex justify-end gap-1">
                    {!c.revoked ? <Button icon={Download} kind="ghost" onClick={() => void print([c], `label-${c.code}.pdf`)} size="sm" /> : null}
                    <Button icon={Pencil} kind="ghost" onClick={() => setDraft({ id: c.id, code: c.code, name: c.name, lat: c.lat, lng: c.lng, radiusM: c.radiusM, critical: c.critical, indoor: c.indoor })} size="sm" />
                    <Button icon={RefreshCw} kind="ghost" onClick={() => void act(() => post(`/checkpoints/${c.id}/replace`, {}))} size="sm">{c.revoked ? 'New label' : 'Replace'}</Button>
                    {!c.revoked ? <Button icon={Ban} kind="ghost" onClick={() => void act(() => post(`/checkpoints/${c.id}/revoke`, {}))} size="sm" /> : null}
                    <Button icon={Trash2} kind="ghost" onClick={() => void act(() => api(`/checkpoints/${c.id}`, { method: 'DELETE' }))} size="sm" />
                  </span>
                ),
              }))}
            />
          )}
          <p className="border-t border-line px-4 py-2.5 text-[11px] text-slate-500">Replace = print a new label; the old one stops working at once. Revoke = the label stops working until you make a new one. Labels print 8 per A4 sheet.</p>
        </Card>
        <Card title="Map · site area and checkpoints">{site ? <MapView center={[site.lat, site.lng]} fence={site.radiusM} height={380} pins={pins} /> : null}</Card>
      </div>
      <NextStep after="checkpoints" refresh={cps.length} />
    </>
  )
}

function CheckpointForm({ draft, site, pins, onClose, onSaved }: { draft: Draft; site: Site; pins: Pin[]; onClose: () => void; onSaved: () => Promise<void> }) {
  const [d, setD] = useState(draft)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const others = useMemo(() => pins.filter((p) => !p.label.startsWith(`${draft.code} ·`)), [pins, draft.code])
  const save = async () => {
    setBusy(true); setError(null)
    const { id, code, ...rest } = d
    try { if (id) await patch(`/checkpoints/${id}`, rest); else await post('/checkpoints', { siteId: site.id, code, ...rest }); await onSaved() } catch (e) { setError(e) } finally { setBusy(false) }
  }
  return (
    <Card className="mb-3" title={d.id ? `Edit checkpoint · ${d.code}` : 'New checkpoint'}>
      <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <div className="grid content-start gap-3 sm:grid-cols-2">
          <Field hint="Printed on the label" label="Code"><input className="input font-mono uppercase" disabled={Boolean(d.id)} maxLength={12} onChange={(e) => setD({ ...d, code: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') })} value={d.code} /></Field>
          <Field label="Name"><input className="input" maxLength={80} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="DG Set Room" value={d.name} /></Field>
          <Field hint="Guard must be this close" label="Radius (m)"><input className="input" max={500} min={5} onChange={(e) => setD({ ...d, radiusM: Number(e.target.value) || 25 })} type="number" value={d.radiusM} /></Field>
          <Field label="Position"><input className="input text-xs" readOnly value={`${d.lat.toFixed(6)}, ${d.lng.toFixed(6)}`} /></Field>
          <label className="flex items-center gap-2 text-sm"><input checked={d.critical} onChange={(e) => setD({ ...d, critical: e.target.checked })} type="checkbox" /> Critical (shown in red, must not be missed)</label>
          <label className="flex items-center gap-2 text-sm"><input checked={d.indoor} onChange={(e) => setD({ ...d, indoor: e.target.checked })} type="checkbox" /> Indoor / basement (GPS not used)</label>
          <div className="sm:col-span-2"><FormError error={error} /></div>
          <div className="flex gap-2 sm:col-span-2"><Button disabled={busy || d.name.trim().length < 2 || !d.code} onClick={() => void save()}>{d.id ? 'Save' : 'Add checkpoint'}</Button><Button kind="ghost" onClick={onClose}>Cancel</Button></div>
        </div>
        <div>
          <MapView center={[d.lat, d.lng]} fence={d.radiusM} height={300} onPick={(lat, lng) => setD({ ...d, lat, lng })} pins={others} zoom={19} />
          <p className="mt-1 text-[11px] text-slate-500">Click the map where the label will be fixed. Tip: for best accuracy, stand at the spot with a phone and read its GPS position.</p>
        </div>
      </div>
    </Card>
  )
}
