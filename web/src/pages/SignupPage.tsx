import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle2, ShieldCheck } from 'lucide-react'
import { Button, Field } from '@jgp/ui'

/** Billing platform creates the agency through the bridge (FireGuard pattern). */
const BILLING = (import.meta.env.VITE_BILLING_BASE as string | undefined) ?? 'https://iotsoft.in'

type Done = { email: string; tempPassword: string; trialEndsAt: string; trialNote?: string }

/** Public self-serve trial signup (ui-kit › Super admin › Public signup page). */
export function SignupPage() {
  const [params] = useSearchParams()
  const [f, setF] = useState({ companyName: '', contactName: '', phone: '', email: '', city: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<Done | null>(null)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (f.phone.replace(/\D/g, '').slice(-10).length !== 10) return setError('Enter a 10-digit mobile number.')
    setBusy(true)
    try {
      const agentCode = params.get('ref') ?? undefined
      const r = await fetch(`${BILLING}/api/guardpatrol/signup`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...f, ...(agentCode ? { agentCode } : {}) }) })
      const b = (await r.json().catch(() => ({}))) as Partial<Done> & { error?: string }
      if (!r.ok || !b.email || !b.tempPassword) throw new Error(b.error || (r.status === 429 ? 'Too many tries. Please wait a few minutes.' : 'Could not create the account. Please try again.'))
      setDone(b as Done)
    } catch (err) {
      setError(err instanceof TypeError ? 'No internet connection. Please try again.' : (err as Error).message)
    } finally { setBusy(false) }
  }

  const ends = done ? new Date(done.trialEndsAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-navy p-10 text-white lg:flex">
        <div className="flex items-center gap-2.5"><span className="grid h-10 w-10 place-items-center rounded-xl bg-amber"><ShieldCheck className="text-navy" size={22} /></span><b className="text-lg">Guard Patrol <span className="text-sm font-bold text-amber">by Jenix</span></b></div>
        <div>
          <div className="text-3xl font-extrabold leading-tight">Every Guard. Every Round.<br />Every Checkpoint. <span className="text-amber">Verified.</span></div>
          <ul className="mt-5 space-y-2 text-sm text-white/85">{['Face + GPS duty check-in on any Android phone', 'QR checkpoints you print yourself — no hardware to buy', 'Works offline in basements and remote sites', 'Reports your clients trust'].map((t) => <li className="flex gap-2" key={t}><CheckCircle2 className="mt-0.5 shrink-0 text-amber" size={16} /> {t}</li>)}</ul>
        </div>
        <div className="text-xs text-white/50">by IOTSoft.in · Jaipur</div>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="mb-5 flex items-center gap-2.5 lg:hidden"><span className="grid h-10 w-10 place-items-center rounded-xl bg-navy"><ShieldCheck className="text-amber" size={22} /></span><b className="text-lg">Guard Patrol <span className="text-sm font-bold text-amber">by Jenix</span></b></div>
          {!done ? (
            <form onSubmit={submit}>
              <h1 className="text-2xl font-extrabold">Start your 3-month free trial</h1>
              <p className="mt-1 text-sm text-slate-500">No card needed. Up to 10 guards and 2 sites.</p>
              <div className="mt-5 space-y-3">
                <Field label="Agency name"><input autoFocus className="input" maxLength={100} onChange={set('companyName')} required value={f.companyName} /></Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Your name"><input autoComplete="name" className="input" maxLength={100} onChange={set('contactName')} required value={f.contactName} /></Field>
                  <Field label="Mobile"><input autoComplete="tel" className="input" inputMode="tel" maxLength={16} onChange={set('phone')} required value={f.phone} /></Field>
                </div>
                <Field label="Email"><input autoComplete="email" className="input" maxLength={120} onChange={set('email')} required type="email" value={f.email} /></Field>
                <Field label="City"><input className="input" maxLength={60} onChange={set('city')} value={f.city} /></Field>
              </div>
              {error && <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700" role="alert">{error}</div>}
              <Button className="mt-5" disabled={busy} full kind="primary" size="lg" type="submit">{busy ? 'Creating your account…' : 'Create my account'}</Button>
              <p className="mt-4 text-center text-sm text-slate-500">Already have an account? <Link className="font-bold text-navy underline" to="/login">Log in</Link></p>
              <p className="mt-2 text-center text-xs text-slate-400">By signing up you agree to our <a className="underline" href="/terms/">terms</a> and <a className="underline" href="/privacy/">privacy notice</a>.</p>
            </form>
          ) : (
            <div className="text-center">
              <CheckCircle2 className="mx-auto text-ok" size={64} />
              <div className="mt-3 text-2xl font-extrabold">Your trial is ready</div>
              <p className="mt-1 text-sm text-slate-500">Trial ends {ends}. Login details are also sent on WhatsApp and email.</p>
              <div className="mx-auto mt-4 max-w-sm space-y-1 rounded-2xl bg-slate-50 p-4 text-left text-sm">
                <div className="flex justify-between gap-3"><span>Login</span><b className="break-all">{done.email}</b></div>
                <div className="flex justify-between gap-3"><span>Temporary password</span><b className="font-mono">{done.tempPassword}</b></div>
              </div>
              <p className="mt-2 text-xs text-slate-500">Note the password now — you will set your own after logging in.</p>
              <Link className="mt-5 inline-flex items-center justify-center rounded-2xl bg-amber px-6 py-3 text-base font-extrabold text-navy hover:brightness-95" to={`/login?u=${encodeURIComponent(done.email)}`}>Open your Guard Patrol dashboard</Link>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
