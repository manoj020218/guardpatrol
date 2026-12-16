import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CheckCircle2, FileSpreadsheet, KeyRound, MapPin, MessageCircle, Plus, Save, ScanFace, Smartphone, Undo2, UserCheck, UserX, Users } from 'lucide-react'
import { Avatar, Button, Card, DataTable, EmptyState, Field, PageHead, StatusBadge, PasswordInput } from '@jgp/ui'
import { patch, post } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/useApi'
import { FormError } from './FormError'
import { NextStep } from './SetupGuide'
import type { GuardRow, ShiftRow, Site } from './types'
import { GuardImport } from './GuardImport'
import { guardInviteText, postingChangeText, waLink } from './invite'

const ROLE_NAME: Record<string, string> = { agency_admin: 'Agency admin', supervisor: 'Supervisor', client: 'Client', guard: 'Guard' }
const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) : '')

/** kind=guards: kit screen A5 (guards + face approval). kind=team: admins, supervisors, client logins. */
export function PeoplePage({ kind, onChange }: { kind: 'guards' | 'team'; onChange: () => void }) {
  const { me, agencyName } = useAuth()
  const list = useApi<{ users: GuardRow[] }>(kind === 'guards' ? '/users?role=guard' : '/users')
  const sitesApi = useApi<{ sites: Site[] }>('/sites')
  const sites = sitesApi.data?.sites ?? []
  const shiftsApi = useApi<{ shifts: ShiftRow[] }>(kind === 'guards' ? '/shifts' : null)
  const shifts = shiftsApi.data?.shifts ?? []
  const defaultShift = shifts.find((s) => s.isDefault)
  const [importing, setImporting] = useState(false)
  const siteName = (id: string) => sites.find((s) => s.id === id)?.name ?? 'Archived site'
  const [params] = useSearchParams()
  const [adding, setAdding] = useState(params.get('add') === '1')
  const [resetFor, setResetFor] = useState<GuardRow | null>(null)
  const [sitesFor, setSitesFor] = useState<GuardRow | null>(null)
  const [inviteFor, setInviteFor] = useState<{ user: GuardRow; pin?: string } | null>(null)
  /** Guards just moved to another site / shift: offer a WhatsApp message (the app also alerts them). */
  const [moved, setMoved] = useState<Array<{ user: GuardRow; siteName: string | null; shiftName: string | null }>>([])
  const [error, setError] = useState<unknown>(null)
  const rows = (list.data?.users ?? []).filter((u) => (kind === 'guards' ? u.role === 'guard' : u.role !== 'guard'))
  const pending = rows.filter((u) => u.face?.state === 'pending')
  const refresh = async () => { await list.reload(); onChange() }
  const act = async (fn: () => Promise<unknown>) => { setError(null); try { await fn(); await refresh() } catch (e) { setError(e) } }
  const closeForms = () => { setAdding(false); setResetFor(null); setSitesFor(null); setImporting(false); setInviteFor(null) }
  const active = rows.filter((u) => u.status === 'active').length
  /** Site / shift picks wait here until the admin presses Save (same habit as every other form). */
  const [drafts, setDrafts] = useState<Record<string, { siteId: string; shiftId: string }>>({})
  const [saving, setSaving] = useState(false)
  const current = (u: GuardRow) => ({ siteId: u.siteIds[0] ?? '', shiftId: u.shiftId ?? '' })
  const draftOf = (u: GuardRow) => drafts[u.id] ?? current(u)
  const editDraft = (u: GuardRow, change: Partial<{ siteId: string; shiftId: string }>) => {
    const next = { ...draftOf(u), ...change }
    const now = current(u)
    setDrafts((d) => {
      const copy = { ...d }
      if (next.siteId === now.siteId && next.shiftId === now.shiftId) delete copy[u.id]
      else copy[u.id] = next
      return copy
    })
  }
  const changed = rows.filter((u) => drafts[u.id])
  const saveDrafts = async (list: GuardRow[]) => {
    setSaving(true); setError(null)
    const done: typeof moved = []
    try {
      for (const u of list) {
        const d = drafts[u.id]
        if (!d) continue
        const now = current(u)
        await patch(`/users/${u.id}`, {
          ...(d.siteId !== now.siteId ? { siteIds: d.siteId ? [d.siteId] : [] } : {}),
          ...(d.shiftId !== now.shiftId ? { shiftId: d.shiftId || null } : {}),
        })
        setDrafts((x) => { const copy = { ...x }; delete copy[u.id]; return copy })
        const shiftLabel = (id: string) => shifts.find((s) => s.id === id)?.name ?? (defaultShift ? defaultShift.name : 'Default shift')
        const siteMoved = d.siteId !== now.siteId && !!d.siteId
        if (siteMoved || d.shiftId !== now.shiftId) done.push({ user: u, siteName: siteMoved ? siteName(d.siteId) : null, shiftName: d.shiftId !== now.shiftId ? shiftLabel(d.shiftId) : null })
      }
      await refresh()
    } catch (e) { setError(e) } finally { setSaving(false); if (done.length) setMoved(done) }
  }
  const undo = (u: GuardRow) => setDrafts((x) => { const copy = { ...x }; delete copy[u.id]; return copy })
  const pickCls = 'input !h-8 !w-auto min-w-[10rem] max-w-[18rem] !py-0 text-xs [field-sizing:content]'
  const dirtyCls = ' !border-amber-500 !bg-amber-50'

  const table = (
    <Card pad={false}>
      {list.loading && !list.data ? <div className="p-6 text-sm text-slate-500">Loading…</div> : rows.length === 0 ? (
        <EmptyState icon={Users} text={kind === 'guards' ? 'Add your first guard to get started.' : 'Add supervisors and client logins.'} title={kind === 'guards' ? 'No guards yet' : 'Only you so far'} />
      ) : kind === 'guards' ? (
        <DataTable
          cols={[{ key: 'g', label: 'Guard' }, { key: 'site', label: 'Site' }, { key: 'shift', label: 'Shift' }, { key: 'face', label: 'Face' }, { key: 'dev', label: 'Phone' }, { key: 's', label: 'Status' }, { key: 'x', label: '', align: 'right' }]}
          rows={rows.map((u) => ({
            g: <span className="flex items-center gap-2.5"><Avatar name={u.name} size={30} /><span><b className="block text-sm">{u.name}</b><span className="text-xs text-slate-500">{[u.empId, u.phone].filter(Boolean).join(' · ')}</span></span></span>,
            site: (
              <>
              <select aria-label={`Site of ${u.name}`} className={pickCls + (draftOf(u).siteId !== current(u).siteId ? dirtyCls : '')} onChange={(e) => editDraft(u, { siteId: e.target.value })} title={sites.find((s) => s.id === draftOf(u).siteId)?.name} value={draftOf(u).siteId}>
                <option value="">— No site —</option>
                {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                {u.siteIds[0] && !sites.some((s) => s.id === u.siteIds[0]) ? <option value={u.siteIds[0]}>Archived site</option> : null}
              </select>
              {u.posting && !drafts[u.id] ? (u.posting.seenAt
                ? (Date.now() - Date.parse(u.posting.seenAt) < 3 * 86_400_000 ? <span className="mt-0.5 block text-[11px] text-ok">✓ Guard saw the change · {when(u.posting.seenAt)}</span> : null)
                : <span className="mt-0.5 block text-[11px] text-amber-700">Guard has not seen the change yet</span>) : null}
              </>
            ),
            shift: (
              <select aria-label={`Shift of ${u.name}`} className={pickCls + (draftOf(u).shiftId !== current(u).shiftId ? dirtyCls : '')} onChange={(e) => editDraft(u, { shiftId: e.target.value })} value={draftOf(u).shiftId}>
                <option value="">{defaultShift ? `${defaultShift.name} (default)` : 'Default'}</option>
                {shifts.filter((s) => !s.isDefault).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            ),
            face: u.face?.state === 'approved' ? <StatusBadge size="sm" tone="ok">Enrolled</StatusBadge> : u.face?.state === 'pending' ? <StatusBadge size="sm" tone="review">Approve</StatusBadge> : u.face?.state === 'rejected' ? <StatusBadge size="sm" tone="warn">Redo asked</StatusBadge> : <StatusBadge size="sm" tone="idle">Not enrolled</StatusBadge>,
            dev: u.device ? <span className="flex items-center gap-1 text-xs text-slate-600"><Smartphone size={13} /> {u.device.model ?? 'Phone linked'}</span> : <span className="text-xs text-slate-400">Not linked yet</span>,
            s: <StatusBadge size="sm" tone={u.status === 'active' ? 'ok' : 'idle'}>{u.status === 'active' ? 'Active' : 'Disabled'}</StatusBadge>,
            x: (
              <span className="flex justify-end gap-1">
                {drafts[u.id] ? (
                  <>
                    <Button disabled={saving} icon={Save} kind="primary" onClick={() => void saveDrafts([u])} size="sm">{saving ? 'Saving…' : 'Save'}</Button>
                    <Button disabled={saving} icon={Undo2} kind="ghost" onClick={() => undo(u)} size="sm">Undo</Button>
                  </>
                ) : null}
                {u.face?.state === 'approved' ? <Button icon={ScanFace} kind="ghost" onClick={() => void act(() => post(`/users/${u.id}/face`, { decision: 'redo', reason: 'Please register your face again' }))} size="sm">Face again</Button> : null}
                {u.device ? <Button icon={Smartphone} kind="ghost" onClick={() => void act(() => post(`/users/${u.id}/device/release`, {}))} size="sm">Allow new phone</Button> : <Button icon={MessageCircle} kind="ghost" onClick={() => { closeForms(); setInviteFor({ user: u }) }} size="sm">Send app</Button>}
                <Button icon={KeyRound} kind="ghost" onClick={() => { closeForms(); setResetFor(u) }} size="sm">New PIN</Button>
                <Button icon={u.status === 'active' ? UserX : UserCheck} kind="ghost" onClick={() => void act(() => patch(`/users/${u.id}`, { status: u.status === 'active' ? 'disabled' : 'active' }))} size="sm">{u.status === 'active' ? 'Disable' : 'Enable'}</Button>
              </span>
            ),
          }))}
        />
      ) : (
        <DataTable
          cols={[{ key: 'p', label: 'Person' }, { key: 'r', label: 'Role' }, { key: 'c', label: 'Login' }, { key: 'site', label: 'Sites' }, { key: 's', label: 'Status' }, { key: 'x', label: '', align: 'right' }]}
          rows={rows.map((u) => ({
            p: <span className="flex items-center gap-2.5"><Avatar name={u.name} size={30} /><b className="text-sm">{u.name}</b></span>,
            r: <span className="text-xs">{ROLE_NAME[u.role]}</span>,
            c: <span className="text-xs text-slate-600">{u.email}{u.phone ? ` · ${u.phone}` : ''}</span>,
            site: u.role === 'agency_admin' ? <span className="text-xs text-slate-500">All sites</span> : <span className="text-xs">{u.siteIds.length ? u.siteIds.map(siteName).join(', ') : <span className="text-warn">No site yet</span>}</span>,
            s: <StatusBadge size="sm" tone={u.status === 'active' ? 'ok' : 'idle'}>{u.status === 'active' ? 'Active' : 'Disabled'}</StatusBadge>,
            x: (
              <span className="flex justify-end gap-1">
                {u.role !== 'agency_admin' ? <Button icon={MapPin} kind="ghost" onClick={() => { closeForms(); setSitesFor(u) }} size="sm">Sites</Button> : null}
                <Button icon={KeyRound} kind="ghost" onClick={() => { closeForms(); setResetFor(u) }} size="sm">Reset password</Button>
                {u.id !== me?.id ? <Button icon={u.status === 'active' ? UserX : UserCheck} kind="ghost" onClick={() => void act(() => patch(`/users/${u.id}`, { status: u.status === 'active' ? 'disabled' : 'active' }))} size="sm">{u.status === 'active' ? 'Disable' : 'Enable'}</Button> : null}
              </span>
            ),
          }))}
        />
      )}
    </Card>
  )

  return (
    <>
      <PageHead
        actions={<div className="flex gap-2">{kind === 'guards' ? <Button icon={FileSpreadsheet} kind="ghost" onClick={() => { closeForms(); setImporting(true) }} size="sm">Bulk add (Excel)</Button> : null}<Button icon={Plus} kind="accent" onClick={() => { closeForms(); setAdding(true) }} size="sm">{kind === 'guards' ? 'Add guard' : 'Add person'}</Button></div>}
        sub={kind === 'guards' ? `${active} active guard${active === 1 ? '' : 's'} · they log in to the Android app with mobile number + PIN` : 'Supervisors and clients see only the sites you give them'}
        title={kind === 'guards' ? 'Guards' : 'Team & clients'}
      />
      {adding ? <AddForm kind={kind} onClose={() => setAdding(false)} onSaved={async (created) => { setAdding(false); await refresh(); if (created?.user.role === 'guard') setInviteFor(created) }} sites={sites} /> : null}
      {inviteFor ? <InviteForm agency={agencyName} key={inviteFor.user.id} onClose={() => setInviteFor(null)} pin={inviteFor.pin} siteName={inviteFor.user.siteIds[0] ? siteName(inviteFor.user.siteIds[0]) : null} user={inviteFor.user} /> : null}
      {importing ? <GuardImport onClose={() => setImporting(false)} onDone={refresh} /> : null}
      {resetFor ? <ResetForm agency={agencyName} onClose={() => setResetFor(null)} siteName={resetFor.siteIds[0] ? siteName(resetFor.siteIds[0]) : null} user={resetFor} /> : null}
      {kind === 'guards' && moved.length ? (
        <div className="mb-3 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          <div className="flex items-start gap-2">
            <span className="flex-1">Saved. The guard's app shows the change with a sound and voice alert as soon as it is opened (and every few minutes while open). To be sure, also tell them on WhatsApp:</span>
            <Button kind="ghost" onClick={() => setMoved([])} size="sm">Close</Button>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {moved.map((m) => (
              <a className="inline-flex items-center gap-1.5 rounded-lg bg-[#25D366] px-3 py-1.5 text-xs font-semibold text-white" href={waLink(m.user.phone, postingChangeText({ agency: agencyName, name: m.user.name, siteName: m.siteName, shiftName: m.shiftName }))} key={m.user.id} rel="noreferrer" target="_blank">
                <MessageCircle size={14} /> Tell {m.user.name} on WhatsApp
              </a>
            ))}
          </div>
        </div>
      ) : null}
      {sitesFor ? <SitesForm onClose={() => setSitesFor(null)} onSaved={async () => { setSitesFor(null); await refresh() }} sites={sites} user={sitesFor} /> : null}
      <div className="mb-3"><FormError error={error ?? list.error} /></div>
      {kind === 'guards' && changed.length ? (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <span className="flex-1">Unsaved change for {changed.map((u) => u.name).join(', ')}. Press Save so the guard's phone gets the new site / shift.</span>
          <Button disabled={saving} icon={Save} kind="primary" onClick={() => void saveDrafts(changed)} size="sm">{saving ? 'Saving…' : changed.length > 1 ? `Save all (${changed.length})` : 'Save'}</Button>
          <Button disabled={saving} kind="ghost" onClick={() => setDrafts({})} size="sm">Undo all</Button>
        </div>
      ) : null}
      {kind === 'guards' && pending.length ? (
        <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
          {table}
          <FaceApproval guard={pending[0]!} key={pending[0]!.id} more={pending.length - 1} onDone={refresh} />
        </div>
      ) : table}
      <NextStep after={kind === 'guards' ? 'guards' : 'supervisor'} refresh={list.data?.users.length ?? 0} />
    </>
  )
}

type FaceDetail = { state: string; liveness: 'blink' | 'turn'; captures: number; enrolledAt: string; enrolledByName: string | null; thumbs: string[] }

/** Kit card "Face enrolment waiting for approval". */
function FaceApproval({ guard, more, onDone }: { guard: GuardRow; more: number; onDone: () => Promise<void> }) {
  const d = useApi<{ face: FaceDetail }>(`/users/${guard.id}/face`)
  const [redo, setRedo] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const f = d.data?.face
  const decide = async (decision: 'approve' | 'redo') => {
    setBusy(true); setError(null)
    try { await post(`/users/${guard.id}/face`, { decision, ...(decision === 'redo' && reason ? { reason } : {}) }); await onDone() } catch (e) { setError(e) } finally { setBusy(false) }
  }
  const labels = ['Front', 'Left', 'Right']
  return (
    <Card title={`Face enrolment waiting for approval${more ? ` (+${more} more)` : ''}`}>
      <div className="flex items-center gap-3"><Avatar name={guard.name} tone="review" /><div><b>{guard.name}</b><div className="text-xs text-slate-500">{[guard.empId, f?.enrolledByName ? `enrolled by ${f.enrolledByName}` : null, when(f?.enrolledAt)].filter(Boolean).join(' · ')}</div></div></div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {labels.map((v, i) => f?.thumbs[i]
          ? <img alt={`${guard.name} ${v}`} className="h-24 w-full rounded-xl object-cover" key={v} src={`data:image/jpeg;base64,${f.thumbs[i]}`} />
          : <div className="grid h-24 place-items-center rounded-xl bg-slate-200 text-[11px] font-semibold text-slate-500" key={v}>{v}</div>)}
      </div>
      <div className="mt-3 space-y-1 text-xs text-slate-600">
        <div className="flex items-center gap-2"><CheckCircle2 className="text-ok" size={14} /> Liveness passed ({f?.liveness === 'turn' ? 'head turn' : '2 blinks'})</div>
        <div className="flex items-center gap-2"><CheckCircle2 className="text-ok" size={14} /> {f ? `${f.captures} capture${f.captures === 1 ? '' : 's'} · one face in frame` : 'Loading…'}</div>
        <div className="flex items-center gap-2"><ScanFace className="text-navy" size={14} /> Stored as encrypted face template on phone + server (no raw photos kept)</div>
      </div>
      {redo ? <div className="mt-3"><Field hint="The guard sees this on the phone" label="What should the guard fix?"><input className="input" maxLength={200} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Remove cap, face the light" value={reason} /></Field></div> : null}
      <div className="mt-3"><FormError error={error ?? d.error} /></div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {redo ? <Button disabled={busy} full kind="ghost" onClick={() => void decide('redo')}>Send back</Button> : <Button disabled={busy} full kind="ghost" onClick={() => setRedo(true)}>Ask to redo</Button>}
        <Button disabled={busy || !f} full kind="primary" onClick={() => void decide('approve')}>Approve</Button>
      </div>
    </Card>
  )
}

function SitesForm({ user, sites, onClose, onSaved }: { user: GuardRow; sites: Site[]; onClose: () => void; onSaved: () => Promise<void> }) {
  const [sel, setSel] = useState<string[]>(user.siteIds.filter((id) => sites.some((s) => s.id === id)))
  const [error, setError] = useState<unknown>(null)
  const save = async () => { setError(null); try { await patch(`/users/${user.id}`, { siteIds: sel }); await onSaved() } catch (e) { setError(e) } }
  return (
    <Card className="mb-3" title={`Sites · ${user.name}`}>
      {sites.length === 0 ? <p className="text-sm text-slate-500">Add a site first (Sites).</p> : (
        <div className="flex flex-wrap gap-2">
          {sites.map((s) => (
            <label className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm" key={s.id}>
              <input checked={sel.includes(s.id)} onChange={(e) => setSel(e.target.checked ? [...sel, s.id] : sel.filter((x) => x !== s.id))} type="checkbox" />{s.name}
            </label>
          ))}
        </div>
      )}
      <div className="mt-3"><FormError error={error} /></div>
      <div className="mt-3 flex gap-2"><Button onClick={() => void save()}>Save</Button><Button kind="ghost" onClick={onClose}>Cancel</Button></div>
    </Card>
  )
}

function AddForm({ kind, sites, onClose, onSaved }: { kind: 'guards' | 'team'; sites: Site[]; onClose: () => void; onSaved: (created?: { user: GuardRow; pin?: string }) => Promise<void> }) {
  const [f, setF] = useState({ role: kind === 'guards' ? 'guard' : 'supervisor', name: '', phone: '', email: '', empId: '', secret: '', siteId: sites.length === 1 ? sites[0]!.id : '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const guard = f.role === 'guard'

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const siteIds = f.siteId && f.role !== 'agency_admin' ? [f.siteId] : []
      const body = guard
        ? { role: 'guard', name: f.name, phone: f.phone, pin: f.secret, siteIds, ...(f.empId ? { empId: f.empId } : {}) }
        : { role: f.role, name: f.name, email: f.email, password: f.secret, siteIds, ...(f.phone ? { phone: f.phone } : {}), ...(f.empId ? { empId: f.empId } : {}) }
      const r = await post<{ user: GuardRow }>('/users', body)
      await onSaved(guard ? { user: r.user, pin: f.secret } : undefined)
    } catch (err) { setError(err) } finally { setBusy(false) }
  }

  return (
    <Card className="mb-3" title={guard ? 'Add guard' : 'Add person'}>
      <form className="grid gap-3 md:grid-cols-3" onSubmit={submit}>
        {kind === 'team' ? (
          <Field label="Role"><select className="input" onChange={set('role')} value={f.role}><option value="supervisor">Supervisor</option><option value="agency_admin">Agency admin</option><option value="client">Client (read-only)</option></select></Field>
        ) : null}
        <Field label="Full name"><input className="input" onChange={set('name')} required value={f.name} /></Field>
        <Field hint={guard ? 'Login for the app' : 'Optional'} label="Mobile number"><input className="input" inputMode="tel" onChange={set('phone')} required={guard} value={f.phone} /></Field>
        {!guard ? <Field hint="Login for the web app" label="Email"><input className="input" onChange={set('email')} required type="email" value={f.email} /></Field> : null}
        <Field label="Employee ID"><input className="input" onChange={set('empId')} value={f.empId} /></Field>
        {f.role !== 'agency_admin' ? (
          <Field hint={guard ? 'Where this guard checks in' : 'More sites can be added later'} label="Site">
            <select className="input" onChange={set('siteId')} value={f.siteId}><option value="">— Choose later —</option>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          </Field>
        ) : null}
        <Field hint={guard ? '4–6 digits; next you can send it with the app link on WhatsApp' : 'At least 8 characters; they must change it on first login'} label={guard ? 'PIN' : 'Temporary password'}>
          <PasswordInput className="input" inputMode={guard ? 'numeric' : undefined} onChange={set('secret')} required value={f.secret} />
        </Field>
        <div className="md:col-span-3"><FormError error={error} /></div>
        <div className="flex gap-2 md:col-span-3"><Button disabled={busy} type="submit">{busy ? 'Saving…' : 'Save'}</Button><Button kind="ghost" onClick={onClose}>Cancel</Button></div>
      </form>
    </Card>
  )
}

function ResetForm({ user, agency, siteName, onClose }: { user: GuardRow; agency: string; siteName: string | null; onClose: () => void }) {
  const [secret, setSecret] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const guard = user.role === 'guard'
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await patch(`/users/${user.id}`, { resetSecret: secret })
      setDone(true)
    } catch (err) { setError(err) } finally { setBusy(false) }
  }
  return (
    <Card className="mb-3" title={`${guard ? 'New PIN' : 'Reset password'} · ${user.name}`}>
      {done ? (
        <div className="flex flex-wrap items-center gap-3 text-sm"><b className="text-ok">Saved.</b> {guard ? 'Tell the guard the new PIN, or send it on WhatsApp.' : 'They must choose their own password at next login.'}
          {guard ? <a className="inline-flex items-center gap-1.5 rounded-lg bg-[#25D366] px-3 py-1.5 text-xs font-semibold text-white" href={waLink(user.phone, guardInviteText({ agency, name: user.name, phone: user.phone, pin: secret, siteName }))} rel="noreferrer" target="_blank"><MessageCircle size={14} /> Send app + login on WhatsApp</a> : null}
          <Button kind="ghost" onClick={onClose} size="sm">Close</Button></div>
      ) : (
        <form className="flex flex-wrap items-end gap-3" onSubmit={submit}>
          <Field hint={guard ? '4–6 digits' : 'At least 8 characters'} label={guard ? 'New PIN' : 'Temporary password'}><PasswordInput className="input" onChange={(e) => setSecret(e.target.value)} required value={secret} /></Field>
          <Button disabled={busy} type="submit">Save</Button>
          <Button kind="ghost" onClick={onClose}>Cancel</Button>
          <div className="w-full"><FormError error={error} /></div>
        </form>
      )}
    </Card>
  )
}


/** WhatsApp the guard the Play Store link + login. PIN is included only when just set (we never keep PINs readable). */
function InviteForm({ user, agency, siteName, pin, onClose }: { user: GuardRow; agency: string; siteName: string | null; pin?: string; onClose: () => void }) {
  const [newPin, setNewPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const usePin = pin ?? (newPin || undefined)
  const text = guardInviteText({ agency, name: user.name, phone: user.phone, pin: usePin, siteName })
  const send = async () => {
    setError(null)
    if (!pin && newPin) {
      if (!/^\d{4,6}$/.test(newPin)) { setError(new Error('PIN must be 4–6 digits')); return }
      // Open the tab now (still inside the click) so the browser does not block it after the save.
      const w = window.open('', '_blank')
      setBusy(true)
      try { await patch(`/users/${user.id}`, { resetSecret: newPin }); if (w) w.location.href = waLink(user.phone, text); else window.location.href = waLink(user.phone, text); onClose() } catch (e) { w?.close(); setError(e) } finally { setBusy(false) }
      return
    }
    window.open(waLink(user.phone, text), '_blank', 'noopener')
    onClose()
  }
  return (
    <Card className="mb-3" title={`Send app + login on WhatsApp · ${user.name}`}>
      <div className="grid gap-3 md:grid-cols-[1fr_1.3fr]">
        <div className="space-y-3 text-sm">
          <p className="text-slate-600">WhatsApp opens with this message to <b>{user.phone}</b>. The guard installs the app from Play Store (or opens it if already installed) and logs in.</p>
          {pin ? <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-800">The PIN you just set is included.</p> : (
            <Field hint="Optional. Typing a PIN here changes the guard's PIN and puts it in the message. Leave empty to send without the PIN." label="New PIN">
              <PasswordInput className="input" inputMode="numeric" maxLength={6} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))} value={newPin} />
            </Field>
          )}
          <FormError error={error} />
          <div className="flex gap-2">
            <Button disabled={busy} icon={MessageCircle} onClick={() => void send()}>{busy ? 'Saving PIN…' : 'Open WhatsApp'}</Button>
            <Button kind="ghost" onClick={onClose}>{pin ? 'Later' : 'Cancel'}</Button>
          </div>
        </div>
        <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-xl bg-[#e7fbe9] p-3 font-sans text-xs text-slate-800">{text}</pre>
      </div>
    </Card>
  )
}
