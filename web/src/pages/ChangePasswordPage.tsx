import { useState, type FormEvent } from 'react'
import { KeyRound } from 'lucide-react'
import { Button, Card, Field } from '@jgp/ui'
import { post } from '../lib/api'
import { useAuth } from '../lib/auth'
import { FormError } from './FormError'

/** Shown instead of the app while the account still has a temporary password. */
export function ChangePasswordPage({ forced }: { forced?: boolean }) {
  const { reload, logout } = useAuth()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [done, setDone] = useState(false)
  const mismatch = again.length > 0 && next !== again

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (mismatch) return
    setBusy(true)
    setError(null)
    try {
      await post('/auth/password', { current, next })
      setDone(true)
      await reload()
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={forced ? 'grid min-h-screen place-items-center p-6' : ''}>
      <Card className="w-full max-w-md" title={forced ? undefined : 'Change password'}>
        <form className="space-y-4" onSubmit={submit}>
          {forced ? (
            <div className="flex items-start gap-3"><KeyRound className="mt-1 text-amber-600" size={22} /><div><h1 className="text-xl font-extrabold">Choose your own password</h1><p className="text-sm text-slate-500">You logged in with a temporary password. Set a new one to continue.</p></div></div>
          ) : null}
          <Field label={forced ? 'Temporary password' : 'Current password'}><input autoComplete="current-password" className="input" onChange={(e) => setCurrent(e.target.value)} required type="password" value={current} /></Field>
          <Field hint="At least 8 characters" label="New password"><input autoComplete="new-password" className="input" minLength={8} onChange={(e) => setNext(e.target.value)} required type="password" value={next} /></Field>
          <Field label="New password again"><input autoComplete="new-password" className="input" onChange={(e) => setAgain(e.target.value)} required type="password" value={again} /></Field>
          {mismatch ? <p className="text-sm text-bad">The two passwords are not the same.</p> : null}
          {done && !forced ? <p className="text-sm font-semibold text-ok">Password changed.</p> : null}
          <FormError error={error} />
          <div className="flex gap-2">
            <Button disabled={busy || mismatch} full type="submit">{busy ? 'Saving…' : 'Save password'}</Button>
            {forced ? <Button className="whitespace-nowrap" kind="ghost" onClick={() => void logout()}>Log out</Button> : null}
          </div>
        </form>
      </Card>
    </div>
  )
}
