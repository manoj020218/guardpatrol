import { AlertTriangle, CheckCircle2, Clock, CloudUpload, Loader2, MapPin, MapPinOff, QrCode, ScanFace, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react'
import { Button, CheckpointStep, G, ProgressRing, StatusBadge, VerifyChip, cx } from '@jgp/ui'
import { useApp } from '../lib/app'
import { usePatrol, type Round } from '../lib/patrol'
import { Page, Top, hhmm } from './parts'

const minsLeft = (r: Round) => Math.max(0, Math.ceil((Date.parse(r.endsAt) - Date.now()) / 60_000))

/** Home (kit 5, on duty): progress of the open round + the big Scan button. */
export function RoundCard() {
  const { t, setView } = useApp()
  const { current, next, nextStop, scan, loaded } = usePatrol()
  if (!loaded) return null
  if (!current) {
    return (
      <>
        <div className={cx('flex items-center gap-4 p-4', G.card)}>
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-slate-100"><Clock className="text-slate-400" size={26} /></span>
          <div className="flex-1">
            <div className={cx('text-base font-extrabold', G.text)}>{t('noRoundNow')}</div>
            {next ? <div className={cx('text-xs font-semibold', G.muted)}>{t('nextRoundAt', { t: hhmm(next.dueAt) })} · {next.routeName}</div> : null}
          </div>
        </div>
        <button className={cx('flex h-16 w-full items-center gap-4 px-5 active:scale-[.98]', G.card)} onClick={() => void scan()} type="button">
          <QrCode className="text-navy" size={30} /><span className={cx('text-base font-extrabold', G.text)}>{t('scan')}</span>
        </button>
      </>
    )
  }
  const pct = current.total ? (current.done / current.total) * 100 : 0
  const complete = ['completed', 'late'].includes(current.status) && !nextStop
  return (
    <>
      <button className={cx('flex w-full items-center gap-4 p-4 text-left', G.card)} onClick={() => setView('round')} type="button">
        <ProgressRing label={`${current.done}/${current.total}`} tone={complete ? 'ok' : 'info'} value={pct} />
        <div className="flex-1">
          <div className={cx('text-xs font-semibold', G.muted)}>{t('progress')} · {current.routeName} · {hhmm(current.dueAt)}</div>
          <div className={cx('text-base font-extrabold', G.text)}>{complete ? t('roundDone') : nextStop ? `${t('nextCheckpoint')}: ${nextStop.name}` : t('roundDone')}</div>
          {!complete ? <div className="mt-0.5 flex items-center gap-1 text-xs font-bold text-warn"><Clock size={12} /> {minsLeft(current)} {t('minLeft')}</div> : null}
        </div>
      </button>
      {!complete ? (
        <button className="flex h-24 w-full items-center gap-4 rounded-2xl bg-amber px-5 text-navy shadow-[0_14px_30px_-14px_rgba(245,166,35,.9)] active:scale-[.98]" onClick={() => void scan()} type="button">
          <QrCode size={44} strokeWidth={2.2} />
          <div className="text-left"><div className="text-xl font-extrabold">{t('scan')}</div>{nextStop ? <div className="text-xs font-semibold opacity-75">{nextStop.code} · {nextStop.name}</div> : null}</div>
        </button>
      ) : null}
    </>
  )
}

/** Kit 6: checkpoint list of the open round, in order. */
export function RoundScreen() {
  const { t, setView } = useApp()
  const { current, rounds, nextStop, scan } = usePatrol()
  return (
    <Page>
      <Top onBack={() => setView('home')} right={current ? <StatusBadge tone="info">{hhmm(current.dueAt)}–{hhmm(current.endsAt)}</StatusBadge> : undefined} title={current?.routeName ?? t('round')} />
      {current ? (
        <>
          <div className={cx('mx-4 mb-3 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold', 'bg-navy-50 text-navy dark:bg-white/10 dark:text-white')}>
            <ShieldCheck size={14} /> {current.ordered ? t('roundOrderFixed') : t('roundOrderAny')}
          </div>
          <div className="flex-1 overflow-auto px-4">
            {current.stops.map((s, i) => (
              <CheckpointStep critical={s.critical} key={s.checkpointId} last={i === current.stops.length - 1} n={i + 1} name={`${s.name}${s.mandatory ? '' : ` (${t('optional')})`}`} status={s.done ? 'done' : s === nextStop ? 'next' : 'pending'} t={t} />
            ))}
          </div>
          <div className="p-4"><Button full icon={QrCode} kind="accent" onClick={() => void scan()} size="xl">{t('scan')}</Button></div>
        </>
      ) : (
        <div className="flex-1 space-y-2 overflow-auto px-4 pb-6">
          <p className={cx('p-2 text-sm font-bold', G.text)}>{t('noRoundNow')}</p>
          <div className={cx('px-1 text-xs font-bold uppercase', G.muted)}>{t('roundsToday')}</div>
          {rounds.map((r) => (
            <div className={cx('flex items-center gap-3 px-4 py-3', G.card)} key={r.id}>
              <span className={cx('text-sm font-extrabold tabular-nums', G.text)}>{hhmm(r.dueAt)}</span>
              <span className={cx('flex-1 text-sm', G.text)}>{r.routeName}</span>
              <span className={cx('text-xs font-bold', G.muted)}>{r.done}/{r.total}</span>
            </div>
          ))}
        </div>
      )}
    </Page>
  )
}

function ResultLayout({ tone, icon: Icon, title, sub, chips, children }: { tone: 'ok' | 'bad' | 'warn' | 'info' | 'review'; icon: typeof CheckCircle2; title: string; sub?: string; chips?: React.ReactNode; children: React.ReactNode }) {
  const bg = { ok: 'bg-ok', bad: 'bg-bad', warn: 'bg-warn', info: 'bg-info', review: 'bg-review' }[tone]
  return (
    <Page>
      <div className={cx('flex flex-col items-center gap-2 px-6 pb-7 pt-10 text-center text-white', bg)}>
        <Icon size={72} strokeWidth={2.2} />
        <div className="text-2xl font-extrabold">{title}</div>
        {sub ? <div className="text-sm opacity-90">{sub}</div> : null}
      </div>
      {chips ? <div className="grid grid-cols-2 gap-2 p-4">{chips}</div> : null}
      <div className="mt-auto space-y-2 p-4">{children}</div>
    </Page>
  )
}

/** Kit 9: random face check during a round — the native face screen opens on Start. */
function RandomFaceScreen() {
  const { t } = useApp()
  const { faceAsk, runFaceCheck } = usePatrol()
  const busy = faceAsk?.state === 'busy'
  return (
    <div className="flex h-full min-h-screen flex-col bg-black">
      <div className="bg-amber px-5 py-3 text-navy"><div className="text-base font-extrabold">{t('randomCheck')}</div><div className="text-xs font-semibold">{t('takes3s')}</div></div>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center text-white">
        <div className="grid h-40 w-40 place-items-center rounded-full border-4 border-amber/80">{busy ? <Loader2 className="animate-spin text-amber" size={56} /> : <ScanFace className="text-amber" size={72} />}</div>
        <div className="text-lg font-bold">{t('lookCamera')}</div>
      </div>
      <div className="space-y-2 bg-black p-4">
        <Button disabled={busy} full icon={ScanFace} kind="success" onClick={() => void runFaceCheck()} size="xl">{t('faceCheckStart')}</Button>
        <Button disabled={busy} full kind="ghost" onClick={() => void runFaceCheck(true)}>{t('faceCheckSkip')}</Button>
      </div>
    </div>
  )
}

/** Kit 8a–8d + saved-for-review / offline / problem screens. */
export function ScanResultScreen() {
  const { t, setView } = useApp()
  const { answer: a, closeAnswer, scan, saveForReview, nextStop, faceAsk } = usePatrol()
  if (!a) return null
  const again = () => { void scan() }
  if (a.result === 'ok' && faceAsk && (faceAsk.state === 'ask' || faceAsk.state === 'busy')) return <RandomFaceScreen />
  if (a.result === 'ok') {
    const r = a.round
    const done = r && ['completed', 'late'].includes(r.status) && !nextStop
    const flagsText = a.flags.includes('OUT_OF_SEQUENCE') ? t('outOfOrder') : null
    return (
      <ResultLayout
        chips={<>
          <VerifyChip detail={a.checkpoint.code} icon={QrCode} label={t('qrValid')} tone="ok" />
          <VerifyChip detail={a.checkpoint.indoor ? '—' : `${a.distanceM} m · ±${a.acc} m`} icon={MapPin} label="GPS" tone="ok" />
          {r ? <VerifyChip detail={hhmm(new Date().toISOString())} icon={Clock} label={a.onTime === false ? t('late') : t('onTime')} tone={a.onTime === false ? 'warn' : 'ok'} /> : null}
          {r ? <VerifyChip detail={`${r.done} ${t('of')} ${r.total}`} icon={CheckCircle2} label={t('round')} tone="info" /> : null}
          {flagsText ? <VerifyChip detail={t('supervisorNotified')} icon={ShieldAlert} label={flagsText} tone="review" /> : null}
          {faceAsk?.state === 'ok' ? <VerifyChip detail={t('randomCheck')} icon={ScanFace} label={t('faceCheckOk')} tone="ok" /> : null}
          {faceAsk?.state === 'nomatch' ? <VerifyChip detail={t('supervisorNotified')} icon={ScanFace} label={t('faceCheckNoMatch')} tone="review" /> : null}
        </>}
        icon={CheckCircle2}
        sub={`${a.checkpoint.name} · ${hhmm(new Date().toISOString())}${a.already ? ` · ${t('alreadyScanned')}` : !r ? ` · ${t('notInRound')}` : ''}`}
        title={done ? t('roundDone') : t('checkpointDone')}
        tone="ok"
      >
        {done ? <p className={cx('pb-2 text-center text-sm font-semibold', G.text)}>{t('allDoneNext')}</p> : null}
        {!done && nextStop ? <Button full icon={QrCode} kind="primary" onClick={again} size="xl">{t('nextCheckpoint')}: {nextStop.name}</Button> : null}
        <Button full icon={AlertTriangle} kind="ghost" onClick={() => { closeAnswer(); setView('incident') }}>{t('report')}</Button>
        <Button full kind="ghost" onClick={closeAnswer} size={done || !nextStop ? 'xl' : undefined}>{t('backHome')}</Button>
      </ResultLayout>
    )
  }
  if (a.result === 'far') {
    return (
      <ResultLayout
        chips={<><VerifyChip detail={a.checkpoint.code} icon={QrCode} label={t('qrValid')} tone="ok" /><VerifyChip detail={`${a.distanceM} m (${t('allowed')} ${a.allowedM} m)`} icon={MapPinOff} label={t('tooFar')} tone="bad" /></>}
        icon={XCircle} sub={t('goCloser')} title={t('tooFar')} tone="bad"
      >
        <Button full icon={QrCode} kind="primary" onClick={again} size="xl">{t('tryAgain')}</Button>
        <Button full kind="ghost" onClick={() => void saveForReview()}>{t('saveAnyway')}</Button>
      </ResultLayout>
    )
  }
  if (a.result === 'weak') {
    return (
      <ResultLayout
        chips={<><VerifyChip detail={a.checkpoint.code} icon={QrCode} label={t('qrValid')} tone="ok" /><VerifyChip detail={`±${a.acc} m (${t('need')} ±${a.needAcc} m)`} icon={MapPin} label={t('weakGps')} tone="warn" /></>}
        icon={AlertTriangle} sub={t('waitGps')} title={t('weakGps')} tone="warn"
      >
        <Button full icon={QrCode} kind="primary" onClick={again} size="xl">{t('tryAgain')}</Button>
        <Button full kind="ghost" onClick={() => void saveForReview()}>{t('saveAnyway')}</Button>
      </ResultLayout>
    )
  }
  if (a.result === 'wrong') {
    const label = a.reason === 'WRONG_SITE_QR' ? t('otherSite') : a.reason === 'REVOKED_QR' ? t('oldQr') : t('unknownQr')
    return (
      <ResultLayout
        chips={<>
          <VerifyChip detail={a.checkpoint ? `${a.otherSite ? `${a.otherSite} · ` : ''}${a.checkpoint.code}` : '—'} icon={QrCode} label={label} tone="bad" />
          {a.reason !== 'UNKNOWN_QR' ? <VerifyChip detail={t('supervisorNotified')} icon={ShieldAlert} label={t('flagged')} tone="review" /> : null}
        </>}
        icon={XCircle} sub={t('scanNextLabel')} title={t('wrongQr')} tone="bad"
      >
        <Button full icon={QrCode} kind="primary" onClick={again} size="xl">{t('tryAgain')}</Button>
        <Button full kind="ghost" onClick={closeAnswer}>{t('backHome')}</Button>
      </ResultLayout>
    )
  }
  if (a.result === 'mock') {
    return <ResultLayout icon={ShieldAlert} sub={t('supervisorNotified')} title={t('errMock')} tone="bad"><Button full kind="primary" onClick={closeAnswer} size="xl">{t('backHome')}</Button></ResultLayout>
  }
  if (a.result === 'review') {
    return <ResultLayout icon={ShieldCheck} sub={`${a.checkpoint.code} · ${a.checkpoint.name}`} title={t('savedReview')} tone="review"><Button full kind="primary" onClick={closeAnswer} size="xl">OK</Button></ResultLayout>
  }
  if (a.result === 'offline') {
    return <ResultLayout icon={CloudUpload} sub={hhmm(a.at)} title={t('savedOffline')} tone="info"><Button full kind="primary" onClick={closeAnswer} size="xl">OK</Button></ResultLayout>
  }
  return (
    <ResultLayout icon={XCircle} title={a.message} tone="bad">
      <Button full icon={QrCode} kind="primary" onClick={again} size="xl">{t('tryAgain')}</Button>
      <Button full kind="ghost" onClick={closeAnswer}>{t('backHome')}</Button>
    </ResultLayout>
  )
}
