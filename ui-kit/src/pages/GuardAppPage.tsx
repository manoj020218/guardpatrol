import { useMemo, useState } from 'react'
import { Languages, Moon, Sun, WifiOff } from 'lucide-react'
import { makeT, type Lang } from '../lib/i18n'
import { PhoneFrame } from '../components/ui/mobile'
import { Tabs, cx } from '../components/ui/basic'
import { GHome, GUARD_SCREENS, type GuardScreen } from '../screens/guard/GuardScreens'

/** Guard app: a live clickable phone + every screen side by side. */
export function GuardAppPage() {
  const [lang, setLang] = useState<Lang>('en')
  const [dark, setDark] = useState(false)
  const [screen, setScreen] = useState<GuardScreen>('login')
  const [view, setView] = useState<'live' | 'all'>('live')
  const t = useMemo(() => makeT(lang), [lang])
  const current = GUARD_SCREENS.find((s) => s.key === screen)!
  const render = (key: GuardScreen, go: (s: GuardScreen) => void) => GUARD_SCREENS.find((s) => s.key === key)!.render({ t, go, dark })

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div>
          <h1 className="h-page">Guard app (Android)</h1>
          <p className="text-sm text-slate-500">Large buttons, little text, English + Hindi, light + dark. Works offline.</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Tabs onChange={setView} options={[{ value: 'live', label: 'Try it (clickable)' }, { value: 'all', label: `All ${GUARD_SCREENS.length + 1} screens` }]} value={view} />
          <button className="flex h-9 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-xs font-bold" onClick={() => setLang(lang === 'en' ? 'hi' : 'en')} type="button"><Languages size={15} /> {lang === 'en' ? 'हिंदी' : 'English'}</button>
          <button className="flex h-9 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-xs font-bold" onClick={() => setDark(!dark)} type="button">{dark ? <Sun size={15} /> : <Moon size={15} />} {dark ? 'Light' : 'Dark'}</button>
        </div>
      </div>

      {view === 'live' ? (
        <div className="grid items-start gap-8 lg:grid-cols-[auto_1fr]">
          <PhoneFrame dark={dark}>{render(screen, setScreen)}</PhoneFrame>
          <div className="space-y-3">
            <div className="card p-4">
              <div className="label">Now showing</div>
              <div className="text-lg font-extrabold">{current.title}</div>
              <p className="text-sm text-slate-600">{current.note}</p>
            </div>
            <div className="card p-4">
              <div className="label mb-2">Jump to a screen</div>
              <div className="flex flex-wrap gap-1.5">
                {GUARD_SCREENS.map((s) => (
                  <button className={cx('rounded-lg px-2.5 py-1.5 text-xs font-semibold', s.key === screen ? 'bg-navy text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200')} key={s.key} onClick={() => setScreen(s.key)} type="button">{s.title}</button>
                ))}
              </div>
            </div>
            <div className="card p-4 text-sm text-slate-600">
              <div className="label mb-1">How to try</div>
              Log in → Start duty → face check → Home. Tap <b>Scan checkpoint</b> and pick a demo result. Hold <b>SOS</b> for 3 seconds. Grey "Demo:" buttons only exist in this kit.
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(350px,1fr))] gap-x-4 gap-y-8">
          {GUARD_SCREENS.map((s) => (
            <PhoneFrame caption={`${s.title} — ${s.note}`} dark={dark} key={s.key}>{s.render({ t, go: () => undefined, dark })}</PhoneFrame>
          ))}
          <PhoneFrame caption="5b · Home while offline — pending uploads shown, everything still works" dark={dark}>
            <GHome dark={dark} go={() => undefined} offline t={t} />
          </PhoneFrame>
        </div>
      )}
      <p className="mt-6 flex items-center gap-1.5 text-xs text-slate-500"><WifiOff size={13} /> Offline: login (72 h policy), check-in, scans, incidents and SOS calls all work without internet and upload later.</p>
    </div>
  )
}
