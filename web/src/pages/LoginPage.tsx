import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { CheckCircle2, ShieldCheck } from 'lucide-react'
import { Button, Field, PasswordInput } from '@jgp/ui'
import { useAuth } from '../lib/auth'
import { FormError } from './FormError'
import { InstallCard } from './InstallCard'

/** Same look as the approved signup page (ui-kit › Super admin › Public signup page). */
export function LoginPage() {
  const { login } = useAuth()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const [id, setId] = useState(params.get('u') ?? '')
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await login(id.trim(), pw)
      nav('/', { replace: true })
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-navy p-10 text-white lg:flex">
        <div className="flex items-center gap-2.5"><span className="grid h-10 w-10 place-items-center rounded-xl bg-amber"><ShieldCheck className="text-navy" size={22} /></span><b className="text-lg">Guard Patrol <span className="text-sm font-bold text-amber">by Jenix</span></b></div>
        <div>
          <div className="text-3xl font-extrabold leading-tight">Every Guard. Every Round.<br />Every Checkpoint. <span className="text-amber">Verified.</span></div>
          <ul className="mt-5 space-y-2 text-sm text-white/85">{['Face + GPS duty check-in on any Android phone', 'QR checkpoints you print yourself', 'Works offline in basements and remote sites', 'Reports your clients trust'].map((t) => <li className="flex gap-2" key={t}><CheckCircle2 className="mt-0.5 shrink-0 text-amber" size={16} /> {t}</li>)}</ul>
        </div>
        <div className="text-xs text-white/50">by IOTSoft.in</div>
      </div>
      <div className="flex items-center justify-center p-6">
        <form className="w-full max-w-sm space-y-4" onSubmit={submit}>
          <InstallCard compact />
          <div className="flex items-center gap-2.5 lg:hidden"><span className="grid h-10 w-10 place-items-center rounded-xl bg-navy"><ShieldCheck className="text-amber" size={22} /></span><b className="text-lg">Guard Patrol <span className="text-sm font-bold text-amber">by Jenix</span></b></div>
          <div>
            <h1 className="text-2xl font-extrabold">Log in</h1>
            <p className="text-sm text-slate-500">Agency admins, supervisors and clients. Guards use the Android app.</p>
            <p className="mt-1 text-xs font-semibold text-slate-400">Patrol proof clients trust: face check-in, QR rounds, GPS, SOS.</p>
          </div>
          <Field label="Email or mobile number"><input autoComplete="username" autoFocus={!params.get('u')} className="input" onChange={(e) => setId(e.target.value)} required value={id} /></Field>
          <Field label="Password"><PasswordInput autoComplete="current-password" autoFocus={Boolean(params.get('u'))} className="input" onChange={(e) => setPw(e.target.value)} required value={pw} /></Field>
          <div className="-mt-2 text-right"><Link className="text-sm font-semibold text-navy underline" to={`/forgot${id.includes('@') || /\d{10}/.test(id) ? `?u=${encodeURIComponent(id.trim())}` : ''}`}>Forgot password?</Link></div>
          <FormError error={error} />
          <Button disabled={busy} full size="lg" type="submit">{busy ? 'Logging in…' : 'Log in'}</Button>
          <p className="text-center text-sm text-slate-500">New security agency? <Link className="font-bold text-navy underline" to="/signup">Start a 3-month free trial</Link></p>
        </form>
      </div>
    </div>
  )
}
