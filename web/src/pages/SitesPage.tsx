import { useMemo, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Archive, Building2, Crosshair, MapPin, Plus } from 'lucide-react'
import { Button, Card, DataTable, EmptyState, Field, MapView, PageHead, StatusBadge } from '@jgp/ui'
import { patch, post } from '../lib/api'
import { useApi } from '../lib/useApi'
import { FormError } from './FormError'
import { NextStep } from './SetupGuide'
import { SaveBar } from './SaveBar'
import { EmergencyEditor, cleanEmergency } from './EmergencyEditor'
import type { Emergency, Site } from './types'

/** Site list. Checkpoints and routes per site come in M3. */
export function SitesPage() {
  const list = useApi<{ sites: Site[] }>('/sites')
  const nav = useNavigate()
  const sites = list.data?.sites ?? []
  return (
    <>
      <PageHead actions={<Button icon={Plus} kind="accent" onClick={() => nav('/sites/new')} size="sm">Add site</Button>} sub="Premises you guard: location, check-in area and local emergency numbers" title="Sites" />
      <FormError error={list.error} />
      <Card pad={false}>
        {list.loading && !list.data ? <div className="p-6 text-sm text-slate-500">Loading…</div> : sites.length === 0 ? (
          <EmptyState icon={Building2} text="Add the first premises your guards protect." title="No sites yet" />
        ) : (
          <DataTable
            cols={[{ key: 'n', label: 'Site' }, { key: 'c', label: 'Client' }, { key: 'r', label: 'Check-in area', align: 'right' }, { key: 'e', label: 'SOS numbers' }, { key: 'x', label: '', align: 'right' }]}
            rows={sites.map((s) => ({
              n: <span className="flex items-center gap-2"><MapPin className="text-slate-400" size={15} /><span><b className="block text-sm">{s.name}</b><span className="text-xs text-slate-500">{s.address ?? `${s.lat.toFixed(5)}, ${s.lng.toFixed(5)}`}</span></span></span>,
              c: <span className="text-xs">{s.clientName ?? '—'}</span>,
              r: <span className="text-xs tabular-nums">{s.radiusM} m · GPS ±{s.minAccuracyM} m</span>,
              e: s.emergency.length ? <span className="text-xs">{s.emergency.filter((e) => e.onSos).map((e) => e.label).join(' · ') || '—'}</span> : <StatusBadge size="sm" tone="idle">Agency defaults</StatusBadge>,
              x: <Button kind="ghost" onClick={() => nav(`/sites/${s.id}`)} size="sm">Open</Button>,
            }))}
          />
        )}
      </Card>
      {sites.length ? <p className="mt-2 text-xs text-slate-500">{sites.length} active site{sites.length === 1 ? '' : 's'}. Checkpoints and QR labels: Set up → Checkpoints. Rounds: Set up → Routes.</p> : null}
      <NextStep after="site" />
    </>
  )
}

const NEW: Omit<Site, 'id' | 'status' | 'timezone'> = { name: '', clientName: '', address: '', lat: 26.9124, lng: 75.7873, radiusM: 150, minAccuracyM: 30, emergency: [] }

/** Kit A2 (site detail) without checkpoints yet: map, location rules, emergency numbers. */
export function SiteEditor({ onChange }: { onChange: () => void }) {
  const { id } = useParams()
  const isNew = id === 'new'
  const list = useApi<{ sites: Site[] }>(isNew ? null : '/sites')
  const site = list.data?.sites.find((s) => s.id === id)
  if (!isNew && list.loading) return <div className="p-6 text-sm text-slate-500">Loading…</div>
  if (!isNew && !site) return <EmptyState icon={Building2} text="It may have been archived." title="Site not found" />
  return <SiteForm initial={site ?? NEW} key={id} onChange={onChange} siteId={isNew ? null : id!} />
}

function SiteForm({ initial, siteId, onChange }: { initial: Omit<Site, 'id' | 'status' | 'timezone'>; siteId: string | null; onChange: () => void }) {
  const nav = useNavigate()
  const [f, setF] = useState({ ...initial, clientName: initial.clientName ?? '', address: initial.address ?? '' })
  const [emergency, setEmergency] = useState<Emergency[]>(initial.emergency)
  const [coords, setCoords] = useState(`${initial.lat.toFixed(6)}, ${initial.lng.toFixed(6)}`)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [saved, setSaved] = useState(false)
  const center = useMemo<[number, number]>(() => [f.lat, f.lng], [f.lat, f.lng])
  const moveTo = (lat: number, lng: number) => { setF((x) => ({ ...x, lat, lng })); setCoords(`${lat.toFixed(6)}, ${lng.toFixed(6)}`) }
  const onCoords = (v: string) => {
    setCoords(v)
    const m = v.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/)
    if (m) setF((x) => ({ ...x, lat: Number(m[1]), lng: Number(m[2]) }))
  }
  const myLocation = () => navigator.geolocation?.getCurrentPosition((p) => moveTo(p.coords.latitude, p.coords.longitude), () => setError(new Error('Location not available')), { enableHighAccuracy: true })

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setError(null); setSaved(false)
    const body = { name: f.name, lat: f.lat, lng: f.lng, radiusM: Number(f.radiusM), minAccuracyM: Number(f.minAccuracyM), emergency: cleanEmergency(emergency), ...(f.clientName ? { clientName: f.clientName } : {}), ...(f.address ? { address: f.address } : {}) }
    try {
      if (siteId) { await patch(`/sites/${siteId}`, body); setSaved(true) }
      else { const r = await post<{ site: Site }>('/sites', body); nav(`/sites/${r.site.id}`, { replace: true }) }
      onChange()
    } catch (err) { setError(err) } finally { setBusy(false) }
  }
  const archive = async () => {
    if (!siteId) return
    try { await patch(`/sites/${siteId}`, { status: 'archived' }); onChange(); nav('/sites') } catch (err) { setError(err) }
  }
  const num = (k: 'radiusM' | 'minAccuracyM') => (e: { target: { value: string } }) => setF({ ...f, [k]: Number(e.target.value) })

  return (
    <form onSubmit={submit}>
      <PageHead
        actions={<>{siteId ? <Button icon={Archive} kind="ghost" onClick={() => void archive()} size="sm">Archive</Button> : null}<Button disabled={busy} kind="accent" size="sm" type="submit">{busy ? 'Saving…' : 'Save site'}</Button></>}
        sub={siteId ? [f.clientName, f.address].filter(Boolean).join(' · ') || 'Site' : 'Click the map to place the site centre'}
        title={siteId ? f.name || 'Site' : 'New site'}
      />
      <div className="mb-3 space-y-2"><FormError error={error} />{saved ? <div className="rounded-xl bg-ok-soft px-4 py-2 text-sm font-semibold text-ok">Saved.</div> : null}</div>
      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Card action={<Button icon={Crosshair} kind="ghost" onClick={myLocation} size="sm">Use my location</Button>} title="Map · check-in area">
          <MapView center={center} fence={f.radiusM} height={420} onPick={moveTo} />
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <Field hint="Paste from Google Maps: latitude, longitude" label="Coordinates"><input className="input" onChange={(e) => onCoords(e.target.value)} value={coords} /></Field>
            <Field label="Address"><input className="input" onChange={(e) => setF({ ...f, address: e.target.value })} value={f.address} /></Field>
          </div>
        </Card>
        <div className="space-y-4">
          <Card title="Site">
            <div className="space-y-3">
              <Field label="Site name"><input className="input" onChange={(e) => setF({ ...f, name: e.target.value })} required value={f.name} /></Field>
              <Field hint="The company you guard this site for" label="Client"><input className="input" onChange={(e) => setF({ ...f, clientName: e.target.value })} value={f.clientName} /></Field>
            </div>
          </Card>
          <Card title="Location rules">
            <div className="space-y-3">
              <Field hint="Guard must be inside this to check in" label="Attendance geofence radius (m)"><input className="input" max={3000} min={20} onChange={num('radiusM')} type="number" value={f.radiusM} /></Field>
              <Field hint="Worse than this = 'weak GPS', not 'out of range'" label="Minimum GPS accuracy (m)"><input className="input" max={500} min={5} onChange={num('minAccuracyM')} type="number" value={f.minAccuracyM} /></Field>
              <p className="text-xs text-slate-500">Mock-location apps are always blocked. Checkpoint radius and indoor exceptions come with checkpoints.</p>
            </div>
          </Card>
          <EmergencyEditor
            foot="Up to 4 numbers can be ticked for the SOS screen. Leave empty to use the agency defaults from Settings."
            intro="Numbers differ by state and city — enter the local police, fire and ambulance numbers for this site. Ticked numbers appear as one-tap call buttons on the guard's SOS screen (work without internet)."
            onChange={setEmergency}
            rows={emergency}
          />
        </div>
      </div>
      {siteId ? <NextStep after="site" /> : null}
      <SaveBar busy={busy} error={error} label="Save site" saved={saved} />
    </form>
  )
}
