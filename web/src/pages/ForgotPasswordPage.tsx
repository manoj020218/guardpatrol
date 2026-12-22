import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { KeyRound, MailCheck } from 'lucide-react'
import { Button, Field, PasswordInput } from '@jgp/ui'
import { post } from '../lib/api'
import { FormError } from './FormError'

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen place-items-center p-6">
      <div className="w-full max-w-sm space-y-4">{children}</div>
    </div>
  )
}

/** "Forgot password?": sends a one-time link (email + WhatsApp) to the account's own address. */
export function ForgotPasswordPage() {
  const [params] = useSearchParams()
  const [login, setLogin] = useState(params.get('u') ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [sent, setSent] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await post('/auth/forgot', { login: login.trim() })
      setSent(true)
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  if (sent) {
    return (
      <Frame>
        <div className="flex items-start gap-3"><MailCheck className="mt-1 text-ok" size={24} /><div><h1 className="text-xl font-extrabold">Check your email and WhatsApp</h1><p className="text-sm text-slate-500">If <b>{login.trim()}</b> has a Guard Patrol account, we sent a link to reset the password. It works for 30 minutes. Not in your inbox? Look in Spam.</p></div></div>
        <p className="text-sm text-slate-500">Guards: your agency sets a new PIN for you.</p>
        <Link className="block text-center text-sm font-bold text-navy underline" to="/login">Back to log in</Link>
      </Frame>
    )
  }
  return (
    <Frame>
      <form className="space-y-4" onSubmit={submit}>
        <div className="flex items-start gap-3"><KeyRound className="mt-1 text-amber-600" size={22} /><div><h1 className="text-xl font-extrabold">Forgot password?</h1><p className="text-sm text-slate-500">Enter the email or mobile number you log in with. We send you a link to choose a new password.</p></div></div>
        <Field label="Email or mobile number"><input autoComplete="username" autoFocus className="input" onChange={(e) => setLogin(e.target.value)} required value={login} /></Field>
        <FormError error={error} />
        <Button disabled={busy} full size="lg" type="submit">{busy ? 'Sending…' : 'Send reset link'}</Button>
        <Link className="block text-center text-sm font-bold text-navy underline" to="/login">Back to log in</Link>
      </form>
    </Frame>
  )
}

/** Opened from the link: choose the new password. */
export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const token = params.get('t') ?? ''
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [doneLogin, setDoneLogin] = useState<string | null>(null)
  const mismatch = again.length > 0 && next !== again

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (mismatch) return
    setBusy(true)
    setError(null)
    try {
      const r = await post<{ login: string }>('/auth/reset', { token, next })
      setDoneLogin(r.login ?? '')
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  if (doneLogin !== null) {
    return (
      <Frame>
        <div className="flex items-start gap-3"><MailCheck className="mt-1 text-ok" size={24} /><div><h1 className="text-xl font-extrabold">Password changed</h1><p className="text-sm text-slate-500">Log in with your new password. Other phones and browsers were logged out.</p></div></div>
        {/* Full page load: any old session on this browser was logged out by the reset. */}
        <Button full onClick={() => window.location.assign(`/app/login${doneLogin ? `?u=${encodeURIComponent(doneLogin)}` : ''}`)} size="lg">Log in</Button>
      </Frame>
    )
  }
  if (!token) {
    return (
      <Frame>
        <h1 className="text-xl font-extrabold">This link is not complete</h1>
        <p className="text-sm text-slate-500">Open the whole link from the message, or ask for a new one.</p>
        <Link className="block text-center text-sm font-bold text-navy underline" to="/forgot">Send a new link</Link>
      </Frame>
    )
  }
  return (
    <Frame>
      <form className="space-y-4" onSubmit={submit}>
        <div className="flex items-start gap-3"><KeyRound className="mt-1 text-amber-600" size={22} /><div><h1 className="text-xl font-extrabold">Choose a new password</h1><p className="text-sm text-slate-500">At least 8 characters. Write it down somewhere safe.</p></div></div>
        <Field label="New password"><PasswordInput autoComplete="new-password" autoFocus className="input" minLength={8} onChange={(e) => setNext(e.target.value)} required value={next} /></Field>
        <Field label="New password again"><PasswordInput autoComplete="new-password" className="input" onChange={(e) => setAgain(e.target.value)} required value={again} /></Field>
        {mismatch ? <p className="text-sm text-bad">The two passwords are not the same.</p> : null}
        <FormError error={error} />
        <Button disabled={busy || mismatch} full size="lg" type="submit">{busy ? 'Saving…' : 'Save new password'}</Button>
        <Link className="block text-center text-sm font-bold text-navy underline" to="/forgot">Link not working? Send a new one</Link>
      </form>
    </Frame>
  )
}
