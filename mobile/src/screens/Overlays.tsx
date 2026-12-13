import { CheckCircle2, Loader2, MapPin, ScanFace, XCircle } from 'lucide-react'
import { Button, G, VerifyChip, cx } from '@jgp/ui'
import { useApp } from '../lib/app'
import { Page, hhmm } from './parts'

export function BusyOverlay() {
  const { busy, t } = useApp()
  if (!busy || busy === 'face') return null // the native face screen covers the app itself
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-navy/80">
      <div className="flex flex-col items-center gap-3 rounded-2xl bg-white px-8 py-6 shadow-xl">
        <Loader2 className="animate-spin text-navy" size={36} />
        <span className="text-sm font-bold text-navy">{busy === 'gps' ? t('gettingGps') : t('sending')}</span>
      </div>
    </div>
  )
}

/** Kit G4: check-in / check-out result, or what went wrong and what to do. */
export function ResultScreen() {
  const { result, clearResult, t, boot, startDuty, endDuty, enrol } = useApp()
  if (!result) return null
  if (!result.ok) {
    const retry = result.kind === 'in' ? startDuty : result.kind === 'out' ? endDuty : result.kind === 'enrol' ? enrol : null
    return (
      <Page>
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          <XCircle className="text-bad" size={80} strokeWidth={2.2} />
          <p className={cx('text-lg font-extrabold', G.text)}>{result.message}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 p-5">
          <Button full kind="ghost" onClick={clearResult} size="xl">{t('back')}</Button>
          {retry ? <Button full kind="primary" onClick={() => { clearResult(); void retry() }} size="xl">{t('tryAgain')}</Button> : null}
        </div>
      </Page>
    )
  }
  const hours = result.workedMin != null ? `${Math.floor(result.workedMin / 60)}:${String(result.workedMin % 60).padStart(2, '0')} h` : null
  return (
    <Page>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        <CheckCircle2 className="text-ok" size={88} strokeWidth={2.2} />
        <div className={cx('text-2xl font-extrabold', G.text)}>{result.kind === 'in' ? t('onDuty') : t('dutyEnded')} · {hhmm(result.at)}</div>
        {result.kind === 'out' && hours ? <div className={cx('text-sm font-bold', G.muted)}>{t('worked')} {hours}</div> : null}
        <div className="grid w-full grid-cols-2 gap-2">
          <VerifyChip detail={`${boot?.me.name ?? ''} · ${result.faceScore}%`} icon={ScanFace} label={t('faceOk')} tone="ok" />
          <VerifyChip detail={`${result.distanceM} m · ±${result.acc} m`} icon={MapPin} label={t('gpsOk')} tone={result.offline ? 'info' : 'ok'} />
        </div>
        <p className={cx('text-xs', G.muted)}>{result.offline ? t('savedOffline') : t('savedAndSent')}</p>
      </div>
      <div className="p-5"><Button full kind="primary" onClick={clearResult} size="xl">OK</Button></div>
    </Page>
  )
}
