import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { KeyRound, Plus, UserCheck, UserX, Users } from 'lucide-react'
import { Avatar, Button, Card, DataTable, EmptyState, Field, PageHead, StatusBadge } from '@jgp/ui'
import { patch, post } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/useApi'
import { FormError } from './FormError'
import type { UserRow } from './types'

const ROLE_NAME: Record<string, string> = { agency_admin: 'Agency admin', supervisor: 'Supervisor', client: 'Client', guard: 'Guard' }

/** kind=guards: kit screen A5 (face / phone columns arrive with M2). kind=team: admins, supervisors, client logins. */
export function PeoplePage({ kind, onChange }: { kind: 'guards' | 'team'; onChange: () => void }) {
  const { me } = useAuth()
  const list = useApi<{ users: UserRow[] }>(kind === 'guards' ? '/users?role=guard' : '/users')
  const [params] = useSearchParams()
  const [adding, setAdding] = useState(params.get('add') === '1')
  const [resetFor, setResetFor] = useState<UserRow | null>(null)
  const [error, setError] = useState<unknown>(null)
  const rows = (list.data?.users ?? []).filter((u) => (kind === 'guards' ? u.role === 'guard' : u.role !== 'guard'))
  const refresh = async () => { await list.reload(); onChange() }

  const toggle = async (u: UserRow) => {
    setError(null)
    try {
      await patch(`/users/${u.id}`, { status: u.status === 'active' ? 'disabled' : 'active' })
      await refresh()
    } catch (e) { setError(e) }
  }

  return (
    <>
      <PageHead
        actions={<Button icon={Plus} kind="accent" onClick={() => { setAdding(true); setResetFor(null) }} size="sm">{kind === 'guards' ? 'Add guard' : 'Add person'}</Button>}
        sub={kind === 'guards' ? 'Guards log in to the Android app with mobile number + PIN' : 'Admins and supervisors manage sites; client logins see only their own sites'}
        title={kind === 'guards' ? 'Guards' : 'Team & clients'}
      />
      {adding ? <AddForm kind={kind} onClose={() => setAdding(false)} onSaved={async () => { setAdding(false); await refresh() }} /> : null}
      {resetFor ? <ResetForm onClose={() => setResetFor(null)} user={resetFor} /> : null}
      <FormError error={error ?? list.error} />
      <Card className="mt-3" pad={false}>
        {list.loading && !list.data ? <div className="p-6 text-sm text-slate-500">Loading…</div> : rows.length === 0 ? (
          <EmptyState icon={Users} text={kind === 'guards' ? 'Add your first guard to get started.' : 'Add supervisors and client logins.'} title={kind === 'guards' ? 'No guards yet' : 'Only you so far'} />
        ) : (
          <DataTable
            cols={[{ key: 'p', label: kind === 'guards' ? 'Guard' : 'Person' }, { key: 'r', label: kind === 'guards' ? 'Employee ID' : 'Role' }, { key: 'c', label: 'Login' }, { key: 's', label: 'Status' }, { key: 'x', label: '', align: 'right' }]}
            rows={rows.map((u) => ({
              p: <span className="flex items-center gap-2.5"><Avatar name={u.name} size={30} /><b className="text-sm">{u.name}</b></span>,
              r: <span className="text-xs">{kind === 'guards' ? (u.empId ?? '—') : ROLE_NAME[u.role]}</span>,
              c: <span className="text-xs text-slate-600">{u.role === 'guard' ? u.phone : u.email}{u.role !== 'guard' && u.phone ? ` · ${u.phone}` : ''}</span>,
              s: <StatusBadge size="sm" tone={u.status === 'active' ? 'ok' : 'idle'}>{u.status === 'active' ? 'Active' : 'Disabled'}</StatusBadge>,
              x: (
                <span className="flex justify-end gap-1">
                  <Button icon={KeyRound} kind="ghost" onClick={() => { setResetFor(u); setAdding(false) }} size="sm">{u.role === 'guard' ? 'New PIN' : 'Reset password'}</Button>
                  {u.id !== me?.id ? <Button icon={u.status === 'active' ? UserX : UserCheck} kind="ghost" onClick={() => void toggle(u)} size="sm">{u.status === 'active' ? 'Disable' : 'Enable'}</Button> : null}
                </span>
              ),
            }))}
          />
        )}
      </Card>
    </>
  )
}

function AddForm({ kind, onClose, onSaved }: { kind: 'guards' | 'team'; onClose: () => void; onSaved: () => Promise<void> }) {
  const [f, setF] = useState({ role: kind === 'guards' ? 'guard' : 'supervisor', name: '', phone: '', email: '', empId: '', secret: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const guard = f.role === 'guard'

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const body = guard
        ? { role: 'guard', name: f.name, phone: f.phone, pin: f.secret, ...(f.empId ? { empId: f.empId } : {}) }
        : { role: f.role, name: f.name, email: f.email, password: f.secret, ...(f.phone ? { phone: f.phone } : {}), ...(f.empId ? { empId: f.empId } : {}) }
      await post('/users', body)
      await onSaved()
    } catch (err) { setError(err) } finally { setBusy(false) }
  }

  return (
    <Card className="mb-3" title={guard ? 'Add guard' : 'Add person'}>
      <form className="grid gap-3 md:grid-cols-3" onSubmit={submit}>
        {!guard || kind === 'team' ? (
          <Field label="Role"><select className="input" onChange={set('role')} value={f.role}><option value="supervisor">Supervisor</option><option value="agency_admin">Agency admin</option><option value="client">Client (read-only)</option></select></Field>
        ) : null}
        <Field label="Full name"><input className="input" onChange={set('name')} required value={f.name} /></Field>
        <Field hint={guard ? 'Login for the app' : 'Optional'} label="Mobile number"><input className="input" inputMode="tel" onChange={set('phone')} required={guard} value={f.phone} /></Field>
        {!guard ? <Field hint="Login for the web app" label="Email"><input className="input" onChange={set('email')} required type="email" value={f.email} /></Field> : null}
        <Field label="Employee ID"><input className="input" onChange={set('empId')} value={f.empId} /></Field>
        <Field hint={guard ? '4–6 digits; tell the guard in person' : 'At least 8 characters; they must change it on first login'} label={guard ? 'PIN' : 'Temporary password'}>
          <input className="input" inputMode={guard ? 'numeric' : undefined} onChange={set('secret')} required type="password" value={f.secret} />
        </Field>
        <div className="md:col-span-3"><FormError error={error} /></div>
        <div className="flex gap-2 md:col-span-3"><Button disabled={busy} type="submit">{busy ? 'Saving…' : 'Save'}</Button><Button kind="ghost" onClick={onClose}>Cancel</Button></div>
      </form>
    </Card>
  )
}

function ResetForm({ user, onClose }: { user: UserRow; onClose: () => void }) {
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
        <div className="flex items-center gap-3 text-sm"><b className="text-ok">Saved.</b> {guard ? 'Tell the guard the new PIN in person.' : 'They must choose their own password at next login.'}<Button kind="ghost" onClick={onClose} size="sm">Close</Button></div>
      ) : (
        <form className="flex flex-wrap items-end gap-3" onSubmit={submit}>
          <Field hint={guard ? '4–6 digits' : 'At least 8 characters'} label={guard ? 'New PIN' : 'Temporary password'}><input className="input" onChange={(e) => setSecret(e.target.value)} required type="password" value={secret} /></Field>
          <Button disabled={busy} type="submit">Save</Button>
          <Button kind="ghost" onClick={onClose}>Cancel</Button>
          <div className="w-full"><FormError error={error} /></div>
        </form>
      )}
    </Card>
  )
}
