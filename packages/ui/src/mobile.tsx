import type { T } from '@jgp/shared'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BatteryMedium, CloudOff, Satellite, Signal, Wifi } from 'lucide-react'
import { cx } from './basic'

/** Phone outline used only by the kit to show app screens (the app itself fills the screen). */
export function PhoneFrame({ children, caption, dark }: { children: ReactNode; caption?: string; dark?: boolean }) {
  return (
    <figure className="flex flex-col items-center gap-2">
      <div className="relative h-[700px] w-[340px] rounded-[44px] bg-[#0b1220] p-[10px] shadow-[0_30px_60px_-30px_rgba(0,0,0,.6)]">
        <div className={cx('relative flex h-full w-full flex-col overflow-hidden rounded-[36px]', dark ? 'dark bg-navy-900' : 'bg-page')}>
          <div className="absolute left-1/2 top-2 z-30 h-5 w-24 -translate-x-1/2 rounded-full bg-black" />
          {children}
        </div>
      </div>
      {caption ? <figcaption className="max-w-[320px] text-center text-xs font-semibold text-slate-600">{caption}</figcaption> : null}
    </figure>
  )
}

/** Android status bar + the app's connectivity strip: GPS fix, online/offline, pending uploads. */
export function StatusBar({ online = true, gps = 8, pending = 0, light }: { online?: boolean; gps?: number | null; pending?: number; light?: boolean }) {
  const fg = light ? 'text-white' : 'text-navy dark:text-white'
  return (
    <div className={cx('relative z-20 flex h-9 items-end justify-between px-6 pb-1 text-[11px] font-semibold', fg)}>
      <span>22:16</span>
      <span className="flex items-center gap-1.5">
        {gps !== null ? <Satellite size={12} /> : null}
        {online ? <Wifi size={12} /> : <CloudOff size={12} />}
        <Signal size={12} />
        <BatteryMedium size={14} />
      </span>
    </div>
  )
}

/** gps = last fix accuracy (m). gpsOn = phone's Location switch, when no fix has been taken yet. */
export function ConnStrip({ online, gps, gpsOn, pending, t }: { online: boolean; gps: number | null; gpsOn?: boolean | null; pending: number; t?: T }) {
  const gpsTone = gps === null ? (gpsOn ? 'bg-ok-soft text-ok' : 'bg-bad-soft text-bad') : gps <= 20 ? 'bg-ok-soft text-ok' : gps <= 50 ? 'bg-warn-soft text-warn' : 'bg-bad-soft text-bad'
  const gpsText = gps !== null ? `GPS ±${gps} m` : gpsOn === true ? (t ? t('gpsOn') : 'GPS on') : gpsOn === false ? (t ? t('gpsOff') : 'GPS off') : t ? t('noGps') : 'No GPS'
  return (
    <div className="flex gap-1.5 px-4">
      <span className={cx('flex items-center gap-1 rounded-full px-2 py-1 text-[10.5px] font-bold', gpsTone)}>
        <Satellite size={11} /> {gpsText}
      </span>
      <span className={cx('flex items-center gap-1 rounded-full px-2 py-1 text-[10.5px] font-bold', online ? 'bg-ok-soft text-ok' : 'bg-warn-soft text-warn')}>
        {online ? <Wifi size={11} /> : <CloudOff size={11} />} {t ? t(online ? 'online' : 'offline') : online ? 'Online' : 'Offline'}
      </span>
      {pending > 0 ? (
        <span className="flex items-center gap-1 rounded-full bg-info-soft px-2 py-1 text-[10.5px] font-bold text-info">↑ {pending} {t ? t('toUpload') : 'to upload'}</span>
      ) : null}
    </div>
  )
}

/** Big round SOS: must be HELD for `holdMs` (no accidental taps). */
export function SosButton({ onFire, size = 120, label = 'SOS', hint }: { onFire?: () => void; size?: number; label?: string; hint?: string }) {
  const [progress, setProgress] = useState(0)
  const holding = useRef(false)
  const start = useRef(0)
  const raf = useRef(0)
  const lastSec = useRef(0)
  const holdMs = 3000
  const off = useRef<() => void>(() => undefined)
  const stop = () => {
    holding.current = false
    cancelAnimationFrame(raf.current)
    off.current()
    setProgress(0)
  }
  const tick = () => {
    if (!holding.current) return
    const p = Math.min(1, (performance.now() - start.current) / holdMs)
    setProgress(p)
    const sec = Math.floor(p * 3)
    if (sec > lastSec.current && sec < 3) { lastSec.current = sec; navigator.vibrate?.(60) }
    if (p >= 1) {
      stop()
      onFire?.()
      return
    }
    raf.current = requestAnimationFrame(tick)
  }
  // Android WebView turns a still finger into a "long press" and cancels the touch (pointercancel / pointerleave),
  // which used to reset the hold before 3 s. Only lifting the finger (anywhere on screen) stops it now.
  const begin = () => {
    if (holding.current) return
    holding.current = true
    start.current = performance.now()
    lastSec.current = 0
    navigator.vibrate?.(60)
    const end = () => stop()
    window.addEventListener('pointerup', end)
    window.addEventListener('touchend', end)
    window.addEventListener('mouseup', end)
    off.current = () => {
      window.removeEventListener('pointerup', end)
      window.removeEventListener('touchend', end)
      window.removeEventListener('mouseup', end)
    }
    raf.current = requestAnimationFrame(tick)
  }
  useEffect(() => () => { cancelAnimationFrame(raf.current); off.current() }, [])
  const active = progress > 0
  const scale = 1 + 0.5 * progress // grows to 1.5x over the 3 s
  const box = Math.round(size * 1.5) + 16
  const r = (size * scale) / 2 + 6
  const c = 2 * Math.PI * r
  const left = Math.max(1, 3 - Math.floor(progress * 3))
  return (
    <div className="flex flex-col items-center gap-2 select-none" style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}>
      <div className="relative grid place-items-center" style={{ width: box, height: box }}>
        {active ? (
          <svg className="pointer-events-none absolute inset-0 -rotate-90" height={box} width={box}>
            <circle cx={box / 2} cy={box / 2} r={r} fill="none" stroke="#FDE68A" strokeWidth={6} strokeDasharray={c} strokeDashoffset={c - c * progress} strokeLinecap="round" />
          </svg>
        ) : null}
        <button
          aria-label={label}
          className={cx('grid place-items-center rounded-full text-white font-extrabold tracking-wider shadow-lg', active ? 'bg-red-800 ring-4 ring-amber-300' : 'sos-pulse bg-bad')}
          onContextMenu={(e) => e.preventDefault()}
          onMouseDown={begin}
          onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* old WebView */ } begin() }}
          onTouchStart={begin}
          style={{ width: size, height: size, fontSize: size * 0.24, touchAction: 'none', transform: `scale(${scale})`, transition: active ? 'none' : 'transform .15s', WebkitTouchCallout: 'none' }}
          type="button"
        >
          {active ? <span className="flex flex-col items-center leading-none"><span style={{ fontSize: size * 0.34 }}>{left}</span><span className="mt-0.5" style={{ fontSize: size * 0.13 }}>{label}</span></span> : label}
        </button>
      </div>
      {hint ? <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-300">{hint}</span> : null}
    </div>
  )
}

/**
 * Camera views. In the app these are NATIVE screens:
 *  - face: @jenix/cap-face-liveness (EdgeFolio) — 2 blinks or head turn, MobileFaceNet, match bar
 *  - qr:   live-camera QR scanner plugin (no gallery import)
 * The kit draws their exact layout.
 */
export function CameraView({ mode, children, score, instruction, t }: { mode: 'face' | 'qr'; children?: ReactNode; score?: number; instruction?: string; t?: T }) {
  return (
    <div className="relative flex-1 overflow-hidden bg-gradient-to-b from-[#1d2a44] via-[#2b3a57] to-[#111827]">
      {/* faux camera texture */}
      <div className="absolute inset-0 opacity-30 [background:radial-gradient(circle_at_30%_20%,#64748b_0,transparent_40%),radial-gradient(circle_at_70%_80%,#475569_0,transparent_45%)]" />
      {mode === 'face' ? (
        <div className="absolute inset-0 grid place-items-center">
          <div className="relative h-[300px] w-[230px] rounded-[50%] border-[3px] border-white/90 shadow-[0_0_0_2000px_rgba(0,0,0,.45)]">
            <svg className="absolute inset-0 m-auto h-[70%] w-[70%] text-white/35" viewBox="0 0 100 120" fill="currentColor"><ellipse cx="50" cy="48" rx="30" ry="38" /><rect x="15" y="88" width="70" height="40" rx="30" /></svg>
          </div>
        </div>
      ) : (
        <div className="absolute inset-0 grid place-items-center">
          <div className="relative h-60 w-60 shadow-[0_0_0_2000px_rgba(0,0,0,.5)] rounded-3xl">
            {[['left-0 top-0', 'border-l-4 border-t-4 rounded-tl-3xl'], ['right-0 top-0', 'border-r-4 border-t-4 rounded-tr-3xl'], ['left-0 bottom-0', 'border-l-4 border-b-4 rounded-bl-3xl'], ['right-0 bottom-0', 'border-r-4 border-b-4 rounded-br-3xl']].map(([pos, b]) => (
              <span className={cx('absolute h-12 w-12 border-amber', pos, b)} key={pos} />
            ))}
            <span className="scanline absolute left-4 right-4 h-0.5 bg-amber shadow-[0_0_12px_2px_rgba(245,166,35,.8)]" />
            <svg className="absolute inset-0 m-auto h-28 w-28 text-white/25" viewBox="0 0 29 29" fill="currentColor">
              {[[0, 0], [22, 0], [0, 22]].map(([x, y]) => (<g key={`${x}${y}`}><rect x={x} y={y} width="7" height="7" /><rect x={x + 1} y={y + 1} width="5" height="5" fill="#2b3a57" /><rect x={x + 2} y={y + 2} width="3" height="3" /></g>))}
              {Array.from({ length: 60 }, (_, i) => <rect key={i} x={(i * 7) % 21 + 8} y={Math.floor((i * 11) % 21) + 4} width="2" height="2" />)}
            </svg>
          </div>
        </div>
      )}
      {instruction ? (
        <div className="absolute left-0 right-0 top-6 text-center">
          <span className="rounded-full bg-black/55 px-4 py-2 text-sm font-bold text-white">{instruction}</span>
        </div>
      ) : null}
      {score !== undefined ? (
        <div className="absolute bottom-6 left-8 right-8">
          <div className="mb-1 flex justify-between text-[11px] font-bold text-white"><span>{t ? t('match') : 'Match'}</span><span>{score}%</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-white/25"><div className={cx('h-full rounded-full', score >= 80 ? 'bg-ok' : score >= 60 ? 'bg-warn' : 'bg-bad')} style={{ width: `${score}%` }} /></div>
        </div>
      ) : null}
      {children}
    </div>
  )
}

/** Guard-app page palette (light + dark). */
export const G = {
  page: 'bg-page dark:bg-navy-900',
  card: 'bg-white dark:bg-navy-700 border border-line dark:border-white/10 rounded-2xl',
  text: 'text-navy dark:text-white',
  muted: 'text-slate-500 dark:text-slate-300',
}
