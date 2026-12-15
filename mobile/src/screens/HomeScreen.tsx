import { useEffect, useState } from 'react'
import { AlertTriangle, CloudUpload, Clock, History, Hourglass, LogOut, MapPin, MapPinOff, RefreshCw, ScanFace } from 'lucide-react'
import { Button, G, SosButton, cx } from '@jgp/ui'
import { api } from '../lib/api'
import { IncomingNote, type Incoming } from './HandoverScreen'
import { QuickStartCard } from './QuickStart'
import { useApp } from '../lib/app'
import { Conn, EmergencyCard, GuardHeader, Page, hhmm } from './parts'
import { RoundCard } from './PatrolScreens'

function Notice({ icon: Icon, title, text, action }: { icon: typeof ScanFace; title: string; text: string; action: React.ReactNode }) {
  return (
    <div className={cx('flex flex-col items-center gap-3 p-6 text-center', G.card)}>
      <Icon className="text-navy" size={44} />
      <div className={cx('text-lg font-extrabold', G.text)}>{title}</div>
      <p className={cx('text-sm', G.muted)}>{text}</p>
      {action}
    </div>
  )
}

function Tile({ icon: Icon, label, onClick, tone }: { icon: typeof Clock; label: string; onClick: () => void; tone?: 'warn' }) {
  return (
    <button className={cx('flex h-20 flex-col items-center justify-center gap-1.5 active:scale-[.97]', G.card)} onClick={onClick} type="button">
      <Icon className={tone === 'warn' ? 'text-warn' : 'text-navy'} size={24} />
      <span className={cx('text-xs font-bold', G.text)}>{label}</span>
    </button>
  )
}

/** Kit G2 (off duty) and G5 (on duty, M2 part), plus face enrolment states. */
export function HomeScreen() {
  const { boot, t, enrol, startDuty, refresh, setView, pending, uploadNow, online } = useApp()
  const [incoming, setIncoming] = useState<Incoming | null>(null)
  const onDuty = Boolean(boot?.duty)
  // Note left by the previous shift: fetched once per duty start.
  useEffect(() => { if (onDuty) void api<{ incoming: (Incoming & { seenAt: string | null }) | null }>('/mobile/handover').then((r) => setIncoming(r.incoming && !r.incoming.seenAt ? r.incoming : null)).catch(() => undefined) }, [onDuty])
  if (!boot) return null
  const site = boot.sites[0]
  const face = boot.face

  let body: React.ReactNode
  if (face.state === 'none' || face.state === 'rejected') {
    body = <Notice action={<Button full icon={ScanFace} kind="primary" onClick={() => void enrol()} size="xl">{t('enrolStart')}</Button>} icon={ScanFace} text={face.state === 'rejected' && face.rejectReason ? `${face.rejectReason}. ${t('enrolText')}` : t('enrolText')} title={face.state === 'rejected' ? t('faceRedoTitle') : t('enrolTitle')} />
  } else if (face.state === 'pending') {
    body = <Notice action={<Button full icon={RefreshCw} kind="ghost" onClick={() => void refresh()}>{t('checkAgain')}</Button>} icon={Hourglass} text={t('faceWaitText')} title={t('faceWaitTitle')} />
  } else if (!site) {
    body = <Notice action={<Button full icon={RefreshCw} kind="ghost" onClick={() => void refresh()}>{t('checkAgain')}</Button>} icon={MapPinOff} text={t('noSiteText')} title={t('noSiteTitle')} />
  } else if (!boot.duty) {
    body = (
      <>
        <div className={cx('p-4', G.card)}>
          <div className={cx('text-xs font-semibold', G.muted)}>{boot.agency.name}</div>
          <div className={cx('text-lg font-extrabold', G.text)}>{site.name}</div>
        </div>
        <div className="flex flex-col items-center gap-3 py-6">
          <button className="grid h-44 w-44 place-items-center rounded-full bg-ok text-white shadow-[0_20px_40px_-15px_rgba(22,163,74,.7)] active:scale-95" onClick={() => void startDuty()} type="button">
            <div className="flex flex-col items-center gap-1"><ScanFace size={46} /><span className="text-lg font-extrabold">{t('startDuty')}</span></div>
          </button>
          <span className={cx('text-xs', G.muted)}>{t('faceGpsCheckin')}</span>
        </div>
      </>
    )
  } else {
    body = (
      <>
        <div className={cx('flex items-center gap-4 p-4', G.card)}>
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-ok-soft"><Clock className="text-ok" size={28} /></span>
          <div className="flex-1">
            <div className={cx('text-xs font-semibold', G.muted)}>{site.name}</div>
            <div className={cx('text-base font-extrabold', G.text)}>{t('onDuty')} {t('since')} {boot.duty.in ? hhmm(boot.duty.in.at) : ''}</div>
          </div>
        </div>
        {incoming ? <IncomingNote note={incoming} onRead={() => setIncoming(null)} /> : null}
        <RoundCard />
        {(
          <div className="grid grid-cols-2 gap-3">
            <Tile icon={MapPin} label={t('round')} onClick={() => setView('round')} />
            <Tile icon={AlertTriangle} label={t('report')} onClick={() => setView('incident')} tone="warn" />
            <Tile icon={History} label={t('history')} onClick={() => setView('history')} />
            <Tile icon={LogOut} label={t('endDuty')} onClick={() => setView('handover')} />
          </div>
        )}
      </>
    )
  }

  return (
    <Page>
      <GuardHeader />
      <Conn />
      <div className="mt-3 flex-1 space-y-3 overflow-auto px-4 pb-6">
        {body}
        <QuickStartCard />
        {pending > 0 ? (
          <button className="flex w-full items-center gap-3 rounded-2xl bg-info-soft px-4 py-3 text-left" disabled={!online} onClick={() => void uploadNow()} type="button">
            <CloudUpload className="text-info" size={22} />
            <div className="flex-1 text-sm"><b className="text-info">{pending} {t('pendingSync')}</b><div className="text-xs text-slate-600">{t('savedSafely')}</div></div>
            {online ? <span className="text-xs font-bold text-info">{t('uploadNow')}</span> : null}
          </button>
        ) : null}
        {!boot.duty && face.state === 'approved' && site ? <button className={cx('flex w-full items-center justify-center gap-2 py-2 text-xs font-bold', G.muted)} onClick={() => setView('history')} type="button"><History size={14} /> {t('history')}</button> : null}
        {face.state === 'approved' && site ? <div className="flex justify-center pt-1"><SosButton hint={t('holdSos')} onFire={() => { navigator.vibrate?.(400); setView('sos') }} size={92} /></div> : null}
        <EmergencyCard />
      </div>
    </Page>
  )
}
