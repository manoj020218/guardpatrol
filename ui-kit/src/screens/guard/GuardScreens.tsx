import type { ReactNode } from 'react'
import {
  AlertTriangle, ArrowLeft, Camera, CheckCircle2, ChevronRight, Clock, CloudUpload, DoorOpen, Droplets, Flame, History,
  KeyRound, LogOut, MapPin, MapPinOff, Mic, Phone, QrCode, ScanFace, ShieldAlert, ShieldCheck, Siren, Stethoscope, Users, Wrench, XCircle, Zap,
} from 'lucide-react'
import type { StringKey, T } from '../../lib/i18n'
import { CHECKPOINTS, SITE_EMERGENCY } from '../../data/mock'
import { Button, ProgressRing, StatusBadge, VerifyChip, cx } from '../../components/ui/basic'
import { CameraView, ConnStrip, G, SosButton, StatusBar } from '../../components/ui/mobile'
import { CheckpointStep } from '../../components/ui/rows'

export type GuardScreen =
  | 'login' | 'offduty' | 'face' | 'checkedin' | 'home' | 'round' | 'scan' | 'scan_ok' | 'scan_far' | 'scan_weak'
  | 'scan_wrong' | 'random_face' | 'incident' | 'incident_sent' | 'sos' | 'offline' | 'handover' | 'history'

export type ScreenProps = { t: T; go: (s: GuardScreen) => void; dark?: boolean }

function Top({ title, back, go, right }: { title: string; back?: GuardScreen; go: (s: GuardScreen) => void; right?: ReactNode }) {
  return (
    <div className="flex items-center gap-2 px-4 py-2">
      {back ? (
        <button className={cx('grid h-10 w-10 place-items-center rounded-xl', G.card)} onClick={() => go(back)} type="button"><ArrowLeft className={G.text} size={19} /></button>
      ) : null}
      <h2 className={cx('flex-1 text-lg font-extrabold', G.text)}>{title}</h2>
      {right}
    </div>
  )
}

/* 1. Login: mobile + PIN; first login on a phone needs OTP (device binding). */
export function GLogin({ t, go }: ScreenProps) {
  return (
    <div className={cx('flex h-full flex-col', G.page)}>
      <StatusBar />
      <div className="flex flex-1 flex-col justify-center gap-5 px-7">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="grid h-16 w-16 place-items-center rounded-2xl bg-navy"><ShieldCheck className="text-amber" size={34} /></span>
          <div className={cx('text-xl font-extrabold', G.text)}>{t('appName')}</div>
          <div className={cx('text-xs', G.muted)}>Shield Force Security Services</div>
        </div>
        <div className="space-y-3">
          <input className="input h-14 text-lg tracking-wide" defaultValue="98290 11042" placeholder={t('mobile')} />
          <input className="input h-14 text-center text-2xl tracking-[.6em]" defaultValue="••••" placeholder={t('pin')} />
          <p className={cx('flex items-center gap-1.5 text-[11px]', G.muted)}><KeyRound size={12} /> {t('otpHint')}</p>
        </div>
        <Button full kind="primary" onClick={() => go('offduty')} size="xl">{t('login')}</Button>
      </div>
      <div className={cx('pb-6 text-center text-[10px]', G.muted)}>English · हिंदी</div>
    </div>
  )
}

/* 2. Off duty: big Start duty. */
export function GOffDuty({ t, go }: ScreenProps) {
  return (
    <div className={cx('flex h-full flex-col', G.page)}>
      <StatusBar />
      <GuardHeader t={t} duty={false} />
      <ConnStrip gps={8} online pending={0} t={t} />
      <div className="mt-4 px-4">
        <div className={cx('p-4', G.card)}>
          <div className={cx('text-xs font-semibold', G.muted)}>{t('tonight')}</div>
          <div className={cx('text-lg font-extrabold', G.text)}>Kota Textiles — Unit 2</div>
          <div className={cx('mt-1 flex items-center gap-1.5 text-sm', G.muted)}><Clock size={14} /> {t('nightShift')} 22:00 – 06:00 · 8 {t('rounds')}</div>
        </div>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6">
        <button className="grid h-44 w-44 place-items-center rounded-full bg-ok text-white shadow-[0_20px_40px_-15px_rgba(22,163,74,.7)] active:scale-95" onClick={() => go('face')} type="button">
          <div className="flex flex-col items-center gap-1"><ScanFace size={46} /><span className="text-lg font-extrabold">{t('startDuty')}</span></div>
        </button>
        <span className={cx('text-xs', G.muted)}>{t('faceGpsCheckin')}</span>
      </div>
    </div>
  )
}

/* 3. Face check-in: native cap-face-liveness screen (EdgeFolio). */
export function GFace({ t, go }: ScreenProps) {
  return (
    <div className="flex h-full flex-col bg-black">
      <StatusBar light />
      <CameraView instruction={t('blinkTwice')} mode="face" score={86} t={t}>
        <div className="absolute bottom-20 left-0 right-0 flex justify-center gap-2">
          <span className="rounded-full bg-ok px-3 py-1 text-xs font-bold text-white">Blink 1 ✓</span>
          <span className="rounded-full bg-white/25 px-3 py-1 text-xs font-bold text-white">Blink 2</span>
        </div>
      </CameraView>
      <div className="flex gap-2 bg-black p-4">
        <Button full kind="ghost" onClick={() => go('offduty')}>{t('cancel')}</Button>
        <Button full kind="success" onClick={() => go('checkedin')}>Demo: matched</Button>
      </div>
    </div>
  )
}

/* 4. Check-in result. */
export function GCheckedIn({ t, go }: ScreenProps) {
  return (
    <div className={cx('flex h-full flex-col', G.page)}>
      <StatusBar />
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        <CheckCircle2 className="text-ok" size={88} strokeWidth={2.2} />
        <div className={cx('text-2xl font-extrabold', G.text)}>{t('onDuty')} · 21:52</div>
        <div className="grid w-full grid-cols-2 gap-2">
          <VerifyChip detail="Ramesh Kumar · 86%" icon={ScanFace} label={t('faceOk')} tone="ok" />
          <VerifyChip detail="38 m · ±8 m" icon={MapPin} label={t('gpsOk')} tone="ok" />
        </div>
        <p className={cx('text-xs', G.muted)}>{t('savedAndSent')}</p>
      </div>
      <div className="p-5"><Button full kind="primary" onClick={() => go('home')} size="xl">OK</Button></div>
    </div>
  )
}

function GuardHeader({ t, duty }: { t: T; duty: boolean }) {
  return (
    <div className="flex items-center gap-3 px-4 pb-2 pt-1">
      <span className="grid h-11 w-11 place-items-center rounded-full bg-navy text-sm font-bold text-white">RK</span>
      <div className="flex-1 leading-tight">
        <div className={cx('font-extrabold', G.text)}>Ramesh Kumar</div>
        <div className={cx('text-xs', G.muted)}>SF-1042 · {t('nightShift')}</div>
      </div>
      <StatusBadge solid tone={duty ? 'ok' : 'idle'}>{duty ? t('onDuty') : t('offDuty')}</StatusBadge>
    </div>
  )
}

/* 5. Home (on duty): the hub. Only the guard's actions — nothing administrative. */
export function GHome({ t, go, offline }: ScreenProps & { offline?: boolean }) {
  return (
    <div className={cx('flex h-full flex-col', G.page)}>
      <StatusBar online={!offline} />
      <GuardHeader t={t} duty />
      <ConnStrip gps={offline ? 12 : 8} online={!offline} pending={offline ? 4 : 0} t={t} />
      <div className="mt-3 space-y-3 overflow-auto px-4 pb-4">
        <div className={cx('flex items-center gap-4 p-4', G.card)}>
          <ProgressRing label="3/8" tone="info" value={37.5} />
          <div className="flex-1">
            <div className={cx('text-xs font-semibold', G.muted)}>{t('progress')} · Night Round A</div>
            <div className={cx('text-base font-extrabold', G.text)}>{t('nextCheckpoint')}: DG Set Room</div>
            <div className="mt-0.5 flex items-center gap-1 text-xs font-bold text-warn"><Clock size={12} /> 29 {t('minLeft')}</div>
          </div>
        </div>
        <button className="flex h-24 w-full items-center gap-4 rounded-2xl bg-amber px-5 text-navy shadow-[0_14px_30px_-14px_rgba(245,166,35,.9)] active:scale-[.98]" onClick={() => go('scan')} type="button">
          <QrCode size={44} strokeWidth={2.2} />
          <div className="text-left"><div className="text-xl font-extrabold">{t('scan')}</div><div className="text-xs font-semibold opacity-75">KT2-04 · DG Set Room</div></div>
        </button>
        <div className="grid grid-cols-2 gap-3">
          <Tile icon={MapPin} label={t('round')} onClick={() => go('round')} />
          <Tile icon={AlertTriangle} label={t('report')} onClick={() => go('incident')} tone="warn" />
          <Tile icon={History} label={t('history')} onClick={() => go('history')} />
          <Tile icon={LogOut} label={t('endDuty')} onClick={() => go('handover')} />
        </div>
        {offline ? (
          <button className="flex w-full items-center gap-3 rounded-2xl bg-info-soft px-4 py-3 text-left" onClick={() => go('offline')} type="button">
            <CloudUpload className="text-info" size={22} />
            <div className="flex-1 text-sm"><b className="text-info">4 {t('scans')} {t('pendingSync')}</b><div className="text-xs text-slate-600">{t('savedSafely')}</div></div>
            <ChevronRight className="text-info" size={18} />
          </button>
        ) : null}
        <div className="flex justify-center pt-1"><SosButton hint={t('holdSos')} onFire={() => go('sos')} size={92} /></div>
      </div>
    </div>
  )
}

function Tile({ icon: Icon, label, onClick, tone }: { icon: typeof MapPin; label: string; onClick: () => void; tone?: 'warn' }) {
  return (
    <button className={cx('flex h-20 flex-col items-center justify-center gap-1.5 active:scale-[.97]', G.card)} onClick={onClick} type="button">
      <Icon className={tone === 'warn' ? 'text-warn' : 'text-navy dark:text-amber'} size={24} />
      <span className={cx('text-xs font-bold', G.text)}>{label}</span>
    </button>
  )
}

/* 6. Round: checkpoint list in order. */
export function GRound({ t, go, dark }: ScreenProps) {
  return (
    <div className={cx('flex h-full flex-col', G.page)}>
      <StatusBar />
      <Top back="home" go={go} right={<StatusBadge tone="info">22:00–22:45</StatusBadge>} title="Night Round A" />
      <div className={cx('mx-4 mb-3 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold', 'bg-navy-50 text-navy dark:bg-white/10 dark:text-white')}>
        <ShieldCheck size={14} /> {t('roundRules')}
      </div>
      <div className="flex-1 overflow-auto px-4">
        {CHECKPOINTS.map((c, i) => (
          <CheckpointStep t={t} critical={c.critical} dark={dark} indoor={c.indoor} key={c.id} last={i === CHECKPOINTS.length - 1} n={i + 1} name={c.name} status={c.status} time={c.scanned} />
        ))}
      </div>
      <div className="p-4"><Button full icon={QrCode} kind="accent" onClick={() => go('scan')} size="xl">{t('scan')}</Button></div>
    </div>
  )
}

/* 7. Live QR scan — camera only, no gallery. GPS fix captured with the scan. */
export function GScan({ t, go }: ScreenProps) {
  return (
    <div className="flex h-full flex-col bg-black">
      <StatusBar light />
      <CameraView instruction={t('scanHint')} mode="qr">
        <div className="absolute bottom-5 left-0 right-0 flex justify-center">
          <span className="flex items-center gap-1.5 rounded-full bg-ok px-3 py-1.5 text-xs font-bold text-white"><MapPin size={13} /> GPS ±8 m · {t('ready')}</span>
        </div>
      </CameraView>
      <div className="grid grid-cols-2 gap-2 bg-black p-3">
        <Button kind="success" onClick={() => go('scan_ok')} size="sm">Demo: OK</Button>
        <Button kind="danger" onClick={() => go('scan_far')} size="sm">Demo: too far</Button>
        <Button kind="ghost" onClick={() => go('scan_weak')} size="sm">Demo: weak GPS</Button>
        <Button kind="ghost" onClick={() => go('scan_wrong')} size="sm">Demo: wrong QR</Button>
      </div>
    </div>
  )
}

function ResultScreen({ tone, icon: Icon, title, sub, chips, children }: { tone: 'ok' | 'bad' | 'warn'; icon: typeof CheckCircle2; title: string; sub?: string; chips: ReactNode; children: ReactNode }) {
  const bg = { ok: 'bg-ok', bad: 'bg-bad', warn: 'bg-warn' }[tone]
  return (
    <div className={cx('flex h-full flex-col', G.page)}>
      <div className={cx('flex flex-col items-center gap-2 px-6 pb-7 pt-2 text-center text-white', bg)}>
        <StatusBar light />
        <Icon size={72} strokeWidth={2.2} />
        <div className="text-2xl font-extrabold">{title}</div>
        {sub ? <div className="text-sm opacity-90">{sub}</div> : null}
      </div>
      <div className="grid grid-cols-2 gap-2 p-4">{chips}</div>
      <div className="mt-auto space-y-2 p-4">{children}</div>
    </div>
  )
}

/* 8a. Scan accepted. */
export function GScanOk({ t, go }: ScreenProps) {
  return (
    <ResultScreen
      chips={<>
        <VerifyChip detail="KT2-04" icon={QrCode} label={t('qrValid')} tone="ok" />
        <VerifyChip detail="6 m · ±8 m" icon={MapPin} label="GPS" tone="ok" />
        <VerifyChip detail="22:24:08" icon={Clock} label={t('onTime')} tone="ok" />
        <VerifyChip detail={`4 ${t('of')} 8`} icon={CheckCircle2} label={t('round')} tone="info" />
      </>}
      icon={CheckCircle2}
      sub="DG Set Room · 22:24"
      title={t('checkpointDone')}
      tone="ok"
    >
      <Button full kind="primary" onClick={() => go('random_face')} size="xl">{t('nextCheckpoint')}: Finished Goods Warehouse</Button>
      <Button full icon={AlertTriangle} kind="ghost" onClick={() => go('incident')}>{t('report')}</Button>
    </ResultScreen>
  )
}

/* 8b. Out of radius (good GPS): not saved as verified. */
export function GScanFar({ t, go }: ScreenProps) {
  return (
    <ResultScreen
      chips={<>
        <VerifyChip detail="KT2-04" icon={QrCode} label={t('qrValid')} tone="ok" />
        <VerifyChip detail={`64 m (${t('allowed')} 20 m)`} icon={MapPinOff} label={t('tooFar')} tone="bad" />
      </>}
      icon={XCircle}
      sub={t('goCloser')}
      title={t('tooFar')}
      tone="bad"
    >
      <Button full icon={QrCode} kind="primary" onClick={() => go('scan')} size="xl">{t('tryAgain')}</Button>
      <Button full kind="ghost" onClick={() => go('home')}>{t('saveAnyway')}</Button>
    </ResultScreen>
  )
}

/* 8c. Weak GPS — NOT a violation: different colour, different advice. */
export function GScanWeak({ t, go }: ScreenProps) {
  return (
    <ResultScreen
      chips={<>
        <VerifyChip detail="KT2-06" icon={QrCode} label={t('qrValid')} tone="ok" />
        <VerifyChip detail={`±85 m (${t('need')} ±30 m)`} icon={MapPin} label={t('weakGps')} tone="warn" />
      </>}
      icon={AlertTriangle}
      sub={t('waitGps')}
      title={t('weakGps')}
      tone="warn"
    >
      <Button full icon={QrCode} kind="primary" onClick={() => go('scan')} size="xl">{t('tryAgain')}</Button>
      <Button full icon={Camera} kind="ghost" onClick={() => go('scan_ok')}>{t('saveAnyway')} + {t('addPhoto')}</Button>
    </ResultScreen>
  )
}

/* 8d. Wrong / revoked / other-site QR. */
export function GScanWrong({ t, go }: ScreenProps) {
  return (
    <ResultScreen
      chips={<>
        <VerifyChip detail="Green Valley · CP-07" icon={QrCode} label={t('otherSite')} tone="bad" />
        <VerifyChip detail={t('supervisorNotified')} icon={ShieldAlert} label={t('flagged')} tone="review" />
      </>}
      icon={XCircle}
      sub={t('scanNextLabel')}
      title={t('wrongQr')}
      tone="bad"
    >
      <Button full icon={QrCode} kind="primary" onClick={() => go('scan')} size="xl">{t('tryAgain')}</Button>
    </ResultScreen>
  )
}

/* 9. Random face check during a round (configurable %). */
export function GRandomFace({ t, go }: ScreenProps) {
  return (
    <div className="flex h-full flex-col bg-black">
      <StatusBar light />
      <div className="bg-amber px-5 py-3 text-navy"><div className="text-base font-extrabold">{t('randomCheck')}</div><div className="text-xs font-semibold">{t('takes3s')}</div></div>
      <CameraView instruction={t('lookCamera')} mode="face" score={91} t={t} />
      <div className="bg-black p-4"><Button full kind="success" onClick={() => go('home')} size="lg">Demo: matched → continue</Button></div>
    </div>
  )
}

const CATS: Array<[StringKey, typeof Flame]> = [
  ['catEntry', Users], ['catFire', Flame], ['catTheft', ShieldAlert], ['catWater', Droplets], ['catElectric', Zap], ['catSuspicious', AlertTriangle],
  ['catDamage', Wrench], ['catMedical', Stethoscope], ['catDoor', DoorOpen], ['catOther', ChevronRight],
]

/* 10. Incident report: one-tap category, photos, voice, severity. */
export function GIncident({ t, go }: ScreenProps) {
  return (
    <div className={cx('flex h-full flex-col', G.page)}>
      <StatusBar />
      <Top back="home" go={go} title={t('report')} />
      <div className="flex-1 space-y-3 overflow-auto px-4 pb-3">
        <div className={cx('text-xs font-bold', G.muted)}>{t('category')}</div>
        <div className="grid grid-cols-3 gap-2">
          {CATS.map(([label, Icon], i) => (
            <button className={cx('flex h-[74px] flex-col items-center justify-center gap-1 rounded-xl border text-center', i === 8 ? 'border-amber bg-amber-50 ring-2 ring-amber' : 'border-line bg-white dark:bg-navy-700 dark:border-white/10')} key={label} type="button">
              <Icon className={i === 8 ? 'text-amber-700' : 'text-navy dark:text-white'} size={20} />
              <span className={cx('px-1 text-[10px] font-bold leading-tight', i === 8 ? 'text-navy' : G.text)}>{t(label)}</span>
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <div className="grid h-20 w-20 place-items-center rounded-xl bg-slate-300 text-[10px] font-bold text-slate-600">photo 1</div>
          <div className="grid h-20 w-20 place-items-center rounded-xl bg-slate-300 text-[10px] font-bold text-slate-600">photo 2</div>
          <button className="grid h-20 w-20 place-items-center rounded-xl border-2 border-dashed border-slate-300 text-slate-500" type="button"><Camera size={22} /></button>
        </div>
        <button className={cx('flex w-full items-center gap-3 px-4 py-3', G.card)} type="button">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-bad text-white"><Mic size={18} /></span>
          <span className={cx('text-sm font-bold', G.text)}>{t('voice')} · 0:12</span>
        </button>
        <div className={cx('text-xs font-bold', G.muted)}>{t('severity')}</div>
        <div className="grid grid-cols-4 gap-1.5">
          {([['sevLow', 'bg-idle-soft text-idle'], ['sevMedium', 'bg-warn text-white'], ['sevHigh', 'bg-bad-soft text-bad'], ['sevCritical', 'bg-bad-soft text-bad']] as Array<[StringKey, string]>).map(([l, c]) => (
            <span className={cx('rounded-lg py-2 text-center text-xs font-bold', c)} key={l}>{t(l)}</span>
          ))}
        </div>
        <div className={cx('flex items-center gap-2 text-[11px]', G.muted)}><MapPin size={12} /> Rear Gate · 26.7804, 75.8331 ±9 m · 22:11</div>
      </div>
      <div className="p-4"><Button full kind="primary" onClick={() => go('incident_sent')} size="xl">{t('send')}</Button></div>
    </div>
  )
}

/* 11. Incident saved (offline-aware). */
export function GIncidentSent({ t, go }: ScreenProps) {
  return (
    <div className={cx('flex h-full flex-col items-center justify-center gap-4 px-6 text-center', G.page)}>
      <CheckCircle2 className="text-ok" size={80} />
      <div className={cx('text-xl font-extrabold', G.text)}>{t('incident')} IN-318 — {t('sent')}</div>
      <div className={cx('text-sm', G.muted)}>{t('supervisorNotified')} · Naresh ({t('supervisor')})</div>
      <div className="w-full rounded-xl bg-info-soft px-4 py-3 text-left text-xs text-info"><b>If offline:</b> shows "Saved on phone — will send when online", never "sent".</div>
      <Button full kind="primary" onClick={() => go('home')} size="lg">OK</Button>
    </div>
  )
}

/* 12. SOS active: honest delivery status + call fallback. */
export function GSos({ t, go }: ScreenProps) {
  const steps: Array<[string, string, 'ok' | 'info' | 'idle']> = [
    [t('stepSaved'), '22:31:02', 'ok'],
    [t('stepDelivered'), '22:31:03', 'ok'],
    [t('stepSeen'), t('waiting'), 'info'],
    [t('stepEscalate'), t('in2min'), 'idle'],
  ]
  // Numbers come from the site's emergency list set by the agency admin (they differ by state).
  const calls = SITE_EMERGENCY.filter((c) => c.onSos)
  return (
    <div className="flex h-full flex-col bg-bad text-white">
      <StatusBar light />
      <div className="flex flex-col items-center gap-1 px-6 pb-4 pt-2 text-center">
        <Siren className="animate-pulse" size={64} />
        <div className="text-3xl font-extrabold">{t('sosSent')}</div>
        <div className="text-sm opacity-90">Rear Gate · 26.7804, 75.8331 ±9 m</div>
      </div>
      <div className="mx-4 rounded-2xl bg-white p-4 text-navy">
        {steps.map(([label, time, tone]) => (
          <div className="flex items-center gap-3 py-1.5" key={label}>
            <span className={cx('h-3 w-3 rounded-full', tone === 'ok' ? 'bg-ok' : tone === 'info' ? 'animate-pulse bg-info' : 'bg-slate-300')} />
            <span className="flex-1 text-sm font-bold">{label}</span>
            <span className="text-xs text-slate-500">{time}</span>
          </div>
        ))}
      </div>
      <div className="mt-auto grid grid-cols-2 gap-2 p-4">
        <div className="col-span-2 text-[11px] font-bold uppercase tracking-wide text-white/70">{t('emergencyNumbers')}</div>
        {calls.map((c) => (
          <a className="flex h-14 flex-col items-center justify-center rounded-2xl bg-white px-2 text-center text-bad" href="#sos" key={c.label}>
            <span className="flex items-center gap-1.5 text-sm font-extrabold"><Phone size={16} /> {c.number}</span>
            <span className="truncate text-[10.5px] font-semibold text-slate-600">{c.label}</span>
          </a>
        ))}
        <button className="col-span-2 h-12 rounded-2xl border-2 border-white/60 text-sm font-bold" onClick={() => go('home')} type="button">{t('iAmSafe')}</button>
      </div>
    </div>
  )
}

/* 13. Offline queue. */
export function GOffline({ t, go }: ScreenProps) {
  const items: Array<[string, string]> = [[`${t('scanWord')} · Basement Electrical Room`, '22:31'], [`${t('scanWord')} · Finished Goods Warehouse`, '22:27'], [`${t('scanWord')} · DG Set Room`, '22:24'], [`${t('incident')} IN-318 + 2 ${t('photos')}`, '22:11']]
  return (
    <div className={cx('flex h-full flex-col', G.page)}>
      <StatusBar online={false} />
      <Top back="home" go={go} title={t('waitingUpload')} />
      <ConnStrip gps={12} online={false} pending={4} t={t} />
      <div className="mt-3 flex-1 space-y-2 px-4">
        {items.map(([label, time]) => (
          <div className={cx('flex items-center gap-3 px-4 py-3', G.card)} key={label}>
            <CloudUpload className="text-info" size={20} />
            <div className="flex-1"><div className={cx('text-sm font-bold', G.text)}>{label}</div><div className={cx('text-xs', G.muted)}>{t('recorded')} {time} · {t('offline')}</div></div>
            <StatusBadge size="sm" tone="info">{t('queued')}</StatusBadge>
          </div>
        ))}
        <p className={cx('px-1 pt-2 text-xs', G.muted)}>{t('noDupNote')}</p>
      </div>
      <div className="p-4"><Button full icon={CloudUpload} kind="primary" size="lg">{t('uploadNow')}</Button></div>
    </div>
  )
}

/* 14. Handover + face check-out. */
export function GHandover({ t, go }: ScreenProps) {
  return (
    <div className={cx('flex h-full flex-col', G.page)}>
      <StatusBar />
      <Top back="home" go={go} title={t('handover')} />
      <div className="flex-1 space-y-3 overflow-auto px-4">
        <div className={cx('grid grid-cols-3 gap-2 p-3 text-center', G.card)}>
          {[[t('progress'), '8/8'], [t('incidents'), '1'], [t('hours'), '8:06']].map(([k, v]) => (
            <div key={k}><div className={cx('text-xl font-extrabold', G.text)}>{v}</div><div className={cx('text-[11px]', G.muted)}>{k}</div></div>
          ))}
        </div>
        <label className={cx('block text-xs font-bold', G.muted)}>{t('handingTo')}</label>
        <div className={cx('flex items-center gap-3 px-3 py-2.5', G.card)}>
          <span className="grid h-9 w-9 place-items-center rounded-full bg-navy-50 text-xs font-bold text-navy">AY</span>
          <div className="flex-1"><div className={cx('text-sm font-bold', G.text)}>Arjun Yadav</div><div className={cx('text-xs', G.muted)}>{t('dayShift')} 06:00</div></div>
          <StatusBadge size="sm" tone="ok">{t('checkedIn')}</StatusBadge>
        </div>
        <label className={cx('block text-xs font-bold', G.muted)}>{t('notes')}</label>
        <textarea className="input h-24 py-2" defaultValue="Rear gate lock is weak — incident IN-318 raised. Keys handed over: 6." />
        <div className="grid grid-cols-2 gap-2">
          {[t('keysHanded'), t('registerSigned'), t('torch'), t('uniform')].map((c) => (
            <span className="flex items-center gap-2 rounded-xl bg-ok-soft px-3 py-2 text-xs font-bold text-ok" key={c}><CheckCircle2 size={14} /> {c}</span>
          ))}
        </div>
      </div>
      <div className="p-4"><Button full icon={ScanFace} kind="primary" onClick={() => go('login')} size="xl">{t('endDuty')} ({t('face')})</Button></div>
    </div>
  )
}

/* 15. My duty history. */
export function GHistory({ t, go }: ScreenProps) {
  const days: Array<[string, string, string, 'ok' | 'warn' | 'bad']> = [
    [t('today'), `21:52 – ${t('onDuty')}`, `3/8 ${t('roundsSoFar')}`, 'ok'], ['11 Dec', '21:56 – 06:04', `8/8 ${t('rounds')} · 8:08 h`, 'ok'], ['10 Dec', '22:14 – 06:02', `${t('late')} 14 min · 8/8`, 'warn'],
    ['9 Dec', t('weeklyOff'), '', 'ok'], ['8 Dec', '21:50 – 06:01', `7/8 · 1 ${t('missed')}`, 'bad'],
  ]
  return (
    <div className={cx('flex h-full flex-col', G.page)}>
      <StatusBar />
      <Top back="home" go={go} title={t('history')} />
      <div className="grid grid-cols-3 gap-2 px-4">
        {[[t('present'), '24'], [t('late'), '2'], [t('otHours'), '6']].map(([k, v]) => (
          <div className={cx('p-3 text-center', G.card)} key={k}><div className={cx('text-xl font-extrabold', G.text)}>{v}</div><div className={cx('text-[11px]', G.muted)}>{k} · Dec</div></div>
        ))}
      </div>
      <div className="mt-3 flex-1 space-y-2 overflow-auto px-4">
        {days.map(([d, a, b, tone]) => (
          <div className={cx('flex items-center gap-3 px-4 py-3', G.card)} key={d}>
            <span className={cx('h-10 w-1.5 rounded-full', tone === 'ok' ? 'bg-ok' : tone === 'warn' ? 'bg-warn' : 'bg-bad')} />
            <div className="flex-1"><div className={cx('text-sm font-bold', G.text)}>{d}</div><div className={cx('text-xs', G.muted)}>{a}</div></div>
            <span className={cx('text-xs font-semibold', G.muted)}>{b}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export const GUARD_SCREENS: Array<{ key: GuardScreen; title: string; note: string; render: (p: ScreenProps) => ReactNode }> = [
  { key: 'login', title: '1 · Login', note: 'Mobile + PIN. First login on a new phone needs OTP (device binding).', render: (p) => <GLogin {...p} /> },
  { key: 'offduty', title: '2 · Before duty', note: 'Tonight\'s site and shift. One big Start duty button.', render: (p) => <GOffDuty {...p} /> },
  { key: 'face', title: '3 · Face check-in', note: 'Native EdgeFolio face screen: 2 blinks or head turn, live match bar.', render: (p) => <GFace {...p} /> },
  { key: 'checkedin', title: '4 · Checked in', note: 'Face + GPS both shown. Saved offline if no internet.', render: (p) => <GCheckedIn {...p} /> },
  { key: 'home', title: '5 · Home (on duty)', note: 'Round progress, big Scan, incident, end duty, SOS (hold 3 s).', render: (p) => <GHome {...p} /> },
  { key: 'round', title: '6 · Round', note: 'Checkpoints in order, next one highlighted, critical / indoor tags.', render: (p) => <GRound {...p} /> },
  { key: 'scan', title: '7 · Live QR scan', note: 'Camera only — no gallery. GPS accuracy shown before scanning.', render: (p) => <GScan {...p} /> },
  { key: 'scan_ok', title: '8a · Scan OK', note: 'QR, distance, time and round position — all green.', render: (p) => <GScanOk {...p} /> },
  { key: 'scan_far', title: '8b · Too far', note: 'Good GPS but outside radius → not verified, try again.', render: (p) => <GScanFar {...p} /> },
  { key: 'scan_weak', title: '8c · Weak GPS', note: 'Amber, not red: weak signal is not cheating. Save for review + photo.', render: (p) => <GScanWeak {...p} /> },
  { key: 'scan_wrong', title: '8d · Wrong QR', note: 'Other site / revoked / not in round → flagged for supervisor.', render: (p) => <GScanWrong {...p} /> },
  { key: 'random_face', title: '9 · Random face check', note: 'Appears at random during rounds (rate set by agency).', render: (p) => <GRandomFace {...p} /> },
  { key: 'incident', title: '10 · Report incident', note: 'One-tap category, photos, voice note, severity, auto GPS.', render: (p) => <GIncident {...p} /> },
  { key: 'incident_sent', title: '11 · Incident sent', note: 'Honest status: "sent" only after the server confirms.', render: (p) => <GIncidentSent {...p} /> },
  { key: 'sos', title: '12 · SOS', note: 'Delivery steps, auto-escalation timer, one-tap calls (works offline).', render: (p) => <GSos {...p} /> },
  { key: 'offline', title: '13 · Offline queue', note: 'Everything saved on phone, uploads by itself, no duplicates.', render: (p) => <GOffline {...p} /> },
  { key: 'handover', title: '14 · Handover + check-out', note: 'Shift summary, next guard, notes, checklist, face check-out.', render: (p) => <GHandover {...p} /> },
  { key: 'history', title: '15 · My duty', note: 'Month summary and daily duty list for the guard.', render: (p) => <GHistory {...p} /> },
]
