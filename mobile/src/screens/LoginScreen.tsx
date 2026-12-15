import { useState, type FormEvent } from 'react'
import { ShieldCheck } from 'lucide-react'
import { Button, G, cx, PasswordInput } from '@jgp/ui'
import { useApp } from '../lib/app'
import { Page } from './parts'

/** Kit G1: mobile + PIN (guards; first login links this phone). Supervisors / admins: password, for the SOS alarm. */
export function LoginScreen() {
  const { t, login, loginStaff, loginError, busy, lang, setLang } = useApp()
  const [mobile, setMobile] = useState('')
  const [pin, setPin] = useState('')
  const [staffMode, setStaffMode] = useState(false)
  const [who, setWho] = useState('')
  const [password, setPassword] = useState('')
  const submit = (e: FormEvent) => { e.preventDefault(); void (staffMode ? loginStaff(who, password) : login(mobile, pin)) }
  return (
    <Page>
      <form className="flex flex-1 flex-col justify-center gap-5 px-7" onSubmit={submit}>
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="grid h-16 w-16 place-items-center rounded-2xl bg-navy"><ShieldCheck className="text-amber" size={34} /></span>
          <div className={cx('text-xl font-extrabold', G.text)}>{t('appName')} <span className="text-sm font-bold text-amber">{t('byJenix')}</span></div>
          <div className={cx('max-w-[260px] text-xs leading-snug', G.muted)}>{t('tagline')}</div>
        </div>
        {staffMode ? (
          <div className="space-y-3">
            <div className={cx('text-center text-sm font-bold', G.muted)}>{t('staffLogin')}</div>
            <input autoCapitalize="none" autoComplete="username" className="input h-14 text-base" onChange={(e) => setWho(e.target.value)} placeholder={t('emailOrMobile')} required value={who} />
            <PasswordInput hideLabel={t('hideSecret')} showLabel={t('showSecret')} autoComplete="current-password" className="input h-14 text-base" onChange={(e) => setPassword(e.target.value)} placeholder={t('password')} required value={password} />
            {loginError ? <p className="rounded-xl bg-bad-soft px-3 py-2 text-sm font-semibold text-bad" role="alert">{loginError}</p> : null}
          </div>
        ) : (
        <div className="space-y-3">
          <input autoComplete="tel" className="input h-14 text-lg tracking-wide" inputMode="tel" maxLength={14} onChange={(e) => setMobile(e.target.value)} placeholder={t('mobile')} required value={mobile} />
          <PasswordInput hideLabel={t('hideSecret')} showLabel={t('showSecret')} autoComplete="current-password" className="input h-14 pl-12 text-center text-2xl tracking-[.6em] placeholder:text-base placeholder:tracking-normal" inputMode="numeric" maxLength={6} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} placeholder={t('pin')} required value={pin} />
          {loginError ? <p className="rounded-xl bg-bad-soft px-3 py-2 text-sm font-semibold text-bad" role="alert">{loginError}</p> : null}
        </div>
        )}
        <Button disabled={busy !== null || (staffMode ? who.length < 5 || password.length < 6 : mobile.length < 10 || pin.length < 4)} full kind="primary" size="xl" type="submit">{busy ? t('sending') : t('login')}</Button>
        <button className={cx('text-center text-xs font-bold underline', G.muted)} onClick={() => setStaffMode((x) => !x)} type="button">{staffMode ? t('guardLogin') : t('staffLogin')}</button>
      </form>
      <div className="flex justify-center gap-4 pb-6 text-xs font-semibold">
        <button className={lang === 'en' ? 'text-navy underline' : G.muted} onClick={() => setLang('en')} type="button">English</button>
        <span className={G.muted}>·</span>
        <button className={lang === 'hi' ? 'text-navy underline' : G.muted} onClick={() => setLang('hi')} type="button">हिंदी</button>
      </div>
    </Page>
  )
}
