import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Camera, CheckCircle2, ChevronRight, CloudUpload, DoorOpen, Droplets, Flame, Loader2, MapPin, Mic, ShieldAlert, Square, Stethoscope, Trash2, Users, Wrench, Zap } from 'lucide-react'
import { CATEGORY_KEY, INCIDENT_CATEGORIES, INCIDENT_LIMITS, type IncidentCategory, type Severity } from '@jgp/shared'
import { Button, G, cx } from '@jgp/ui'
import { useApp } from '../lib/app'
import { getFix } from '../lib/device'
import { submitIncident, type MediaItem } from '../lib/incidents'
import { compressPhoto, startRecording, type Recording } from '../lib/media'
import { listen, speechErrorKey, speechLang, speechSupported, stopListening } from '../lib/speech'
import { Page, Top } from './parts'

const ICON: Record<IncidentCategory, typeof Flame> = { entry: Users, fire: Flame, theft: ShieldAlert, water: Droplets, electric: Zap, suspicious: AlertTriangle, damage: Wrench, medical: Stethoscope, door: DoorOpen, other: ChevronRight }
const SEV: Array<[Severity, 'sevLow' | 'sevMedium' | 'sevHigh' | 'sevCritical', string]> = [
  ['low', 'sevLow', 'bg-slate-500'], ['medium', 'sevMedium', 'bg-warn'], ['high', 'sevHigh', 'bg-bad'], ['critical', 'sevCritical', 'bg-bad'],
]
const uuid = (): string => {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6]! & 0x0f) | 0x40
  b[8] = (b[8]! & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
type Fix = { lat: number; lng: number; acc: number; mock: boolean }

/** Kit 10: one-tap category, photos, voice note, severity, GPS → kit 11 sent / saved on phone. */
export function IncidentScreen() {
  const { t, lang, setView, boot, uploadNow } = useApp()
  const [cat, setCat] = useState<IncidentCategory | null>(null)
  const [sev, setSev] = useState<Severity>('medium')
  const [note, setNote] = useState('')
  const [photos, setPhotos] = useState<Array<{ blob: Blob; url: string }>>([])
  const [voice, setVoice] = useState<(Recording & { url: string }) | null>(null)
  const [recording, setRecording] = useState<{ stop: () => Promise<Recording>; since: number } | null>(null)
  const [, tick] = useState(0)
  const [fix, setFix] = useState<Fix | null | 'none'>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [hearing, setHearing] = useState<string | null>(null) // null = not listening; '' or partial text while listening
  const [done, setDone] = useState<{ sent: true; ref: string } | { sent: false } | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const site = boot?.sites.find((s) => s.id === boot.duty?.siteId) ?? boot?.sites[0]

  // GPS once, while the guard fills the form (not a live track: battery).
  useEffect(() => { getFix().then((f) => setFix({ lat: f.lat, lng: f.lng, acc: f.acc, mock: f.mock }), () => setFix('none')) }, [])
  useEffect(() => { if (!recording) return; const id = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(id) }, [recording])
  // Free photo / audio memory when leaving.
  const urls = useRef<string[]>([])
  useEffect(() => () => { urls.current.forEach((u) => URL.revokeObjectURL(u)); stopListening() }, [])
  const keepUrl = (b: Blob) => { const u = URL.createObjectURL(b); urls.current.push(u); return u }

  const addPhoto = async (f: File | undefined) => {
    if (input.current) input.current.value = ''
    if (!f) return
    setMsg(null)
    try { const blob = await compressPhoto(f); setPhotos((p) => [...p, { blob, url: keepUrl(blob) }].slice(0, INCIDENT_LIMITS.photos)) } catch { setMsg(t('errGeneric')) }
  }
  const toggleVoice = async () => {
    setMsg(null)
    if (recording) {
      const r = await recording.stop(); setRecording(null); setVoice({ ...r, url: keepUrl(r.blob) })
      return
    }
    try {
      const stop = await startRecording((r) => { setRecording(null); setVoice({ ...r, url: keepUrl(r.blob) }) })
      setVoice(null); setRecording({ stop, since: Date.now() })
    } catch { setMsg(t('errMic')) }
  }
  // Voice typing (SiteMitra pattern): speak in Hindi/English, the words are added to the note.
  const speak = async () => {
    setMsg(null)
    if (hearing !== null) { stopListening(); return }
    if (recording) { const r = await recording.stop(); setRecording(null); setVoice({ ...r, url: keepUrl(r.blob) }) } // one mic user at a time
    setHearing('')
    try {
      const text = await listen({ lang: speechLang(lang), onPartial: (p) => setHearing(p) })
      if (text) setNote((n) => (n.trim() ? `${n.trim()} ${text}` : text).slice(0, INCIDENT_LIMITS.noteChars))
      else setMsg(t('errSpeechAgain'))
    } catch (e) {
      setMsg(t(speechErrorKey(e)))
    } finally { setHearing(null) }
  }
  const send = async () => {
    stopListening()
    if (!cat) return
    setBusy(true); setMsg(null)
    try {
      if (recording) { const r = await recording.stop(); setRecording(null); setVoice({ ...r, url: keepUrl(r.blob) }) }
      const media: MediaItem[] = photos.map((p, n) => ({ n, kind: 'photo', mime: 'image/jpeg', blob: p.blob }))
      if (voice && voice.blob.size <= INCIDENT_LIMITS.voiceBytes) media.push({ n: media.length, kind: 'voice', mime: voice.mime, blob: voice.blob, durationSec: voice.durationSec })
      const f = fix && fix !== 'none' ? fix : null
      const r = await submitIncident({ clientId: uuid(), category: cat, severity: sev, ...(note.trim() ? { note: note.trim() } : {}), at: new Date().toISOString(), ...(f ? { gps: f } : {}), mediaCount: media.length }, media)
      setDone(r)
      if (!r.sent) void uploadNow()
    } catch (e) {
      setMsg((e as { code?: string }).code === 'NO_SITE' ? t('noSiteText') : t('errGeneric'))
    } finally { setBusy(false) }
  }

  if (done) {
    return (
      <Page>
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          {done.sent ? <CheckCircle2 className="text-ok" size={80} /> : <CloudUpload className="text-info" size={80} />}
          <div className={cx('text-xl font-extrabold', G.text)}>{done.sent ? `${t('incident')} ${done.ref} — ${t('sent')}` : t('savedOffline')}</div>
          {done.sent ? <div className={cx('text-sm', G.muted)}>{t('supervisorNotified')}</div> : null}
        </div>
        <div className="p-5"><Button full kind="primary" onClick={() => setView('home')} size="xl">OK</Button></div>
      </Page>
    )
  }

  const secs = recording ? Math.floor((Date.now() - recording.since) / 1000) : 0
  return (
    <Page>
      <Top onBack={() => setView('home')} title={t('report')} />
      <div className="flex-1 space-y-3 overflow-auto px-4 pb-3">
        <div className={cx('text-xs font-bold', G.muted)}>{t('category')}</div>
        <div className="grid grid-cols-3 gap-2">
          {INCIDENT_CATEGORIES.map((c) => {
            const Icon = ICON[c]
            const on = cat === c
            return (
              <button className={cx('flex h-[74px] flex-col items-center justify-center gap-1 rounded-xl border text-center', on ? 'border-amber bg-amber-50 ring-2 ring-amber' : 'border-line bg-white dark:border-white/10 dark:bg-navy-700')} key={c} onClick={() => setCat(c)} type="button">
                <Icon className={on ? 'text-amber-700' : 'text-navy dark:text-white'} size={20} />
                <span className={cx('px-1 text-[10px] font-bold leading-tight', on ? 'text-navy' : G.text)}>{t(CATEGORY_KEY[c])}</span>
              </button>
            )
          })}
        </div>
        <div className="flex gap-2">
          {photos.map((p, i) => (
            <div className="relative h-20 w-20 overflow-hidden rounded-xl" key={p.url}>
              <img alt="" className="h-full w-full object-cover" src={p.url} />
              <button aria-label={t('removeItem')} className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white" onClick={() => setPhotos((ps) => ps.filter((_, j) => j !== i))} type="button"><Trash2 size={12} /></button>
            </div>
          ))}
          {photos.length < INCIDENT_LIMITS.photos ? (
            <button className="flex h-20 w-20 flex-col items-center justify-center gap-0.5 rounded-xl border-2 border-dashed border-slate-300 text-slate-500" onClick={() => input.current?.click()} type="button"><Camera size={22} /><span className="text-[10px] font-bold">{t('addPhoto')}</span></button>
          ) : null}
          {/* capture → straight to the camera, no gallery */}
          <input accept="image/*" capture="environment" className="hidden" onChange={(e) => void addPhoto(e.target.files?.[0])} ref={input} type="file" />
        </div>
        <div className={cx('flex w-full items-center gap-3 px-4 py-3', G.card)}>
          <button aria-label={t('voice')} className={cx('grid h-11 w-11 shrink-0 place-items-center rounded-full text-white', recording ? 'animate-pulse bg-bad' : 'bg-bad')} onClick={() => void toggleVoice()} type="button">{recording ? <Square size={16} /> : <Mic size={18} />}</button>
          <div className="flex-1">
            <div className={cx('text-sm font-bold', G.text)}>{t('voice')}{recording ? ` · 0:${String(secs).padStart(2, '0')}` : voice ? ` · 0:${String(voice.durationSec).padStart(2, '0')}` : ''}</div>
            <div className={cx('text-[11px]', G.muted)}>{recording ? t('recordingTap') : voice ? '' : t('tapToRecord')}</div>
            {voice && !recording ? <audio className="mt-1 h-8 w-full" controls src={voice.url} /> : null}
          </div>
          {voice && !recording ? <button aria-label={t('removeItem')} className="p-2 text-slate-400" onClick={() => setVoice(null)} type="button"><Trash2 size={16} /></button> : null}
        </div>
        <div className="relative">
          <textarea className={cx('h-20 w-full rounded-xl border border-line bg-white py-2 pl-3 pr-16 text-sm text-navy dark:border-white/10 dark:bg-navy-700 dark:text-white')} maxLength={INCIDENT_LIMITS.noteChars} onChange={(e) => setNote(e.target.value)} placeholder={hearing !== null ? (hearing || t('listeningNow')) : speechSupported() ? t('speakToWrite') : t('describeOptional')} value={hearing ? `${note}${note ? ' ' : ''}${hearing}` : note} readOnly={hearing !== null} />
          {speechSupported() ? (
            <button aria-label={t('speakToWrite')} className={cx('absolute right-2 top-2 grid h-14 w-14 place-items-center rounded-full text-navy shadow', hearing !== null ? 'animate-pulse bg-bad text-white' : 'bg-amber')} onClick={() => void speak()} type="button">{hearing !== null ? <Square size={18} /> : <Mic size={24} />}</button>
          ) : null}
        </div>
        {hearing !== null ? <div className="text-xs font-bold text-bad">{t('listeningNow')}</div> : null}
        <div className={cx('text-xs font-bold', G.muted)}>{t('severity')}</div>
        <div className="grid grid-cols-4 gap-1.5">
          {SEV.map(([s, k, bg]) => <button className={cx('rounded-lg py-2.5 text-center text-xs font-bold', sev === s ? cx(bg, 'text-white') : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-200')} key={s} onClick={() => setSev(s)} type="button">{t(k)}</button>)}
        </div>
        <div className={cx('flex items-center gap-2 text-[11px]', G.muted)}>
          <MapPin size={12} />
          {fix === null ? <><Loader2 className="animate-spin" size={11} /> {t('gettingGps')}</> : fix === 'none' ? t('noGpsSend') : `${site?.name ?? ''} · ${fix.lat.toFixed(5)}, ${fix.lng.toFixed(5)} ±${Math.round(fix.acc)} m`}
        </div>
        {msg ? <p className="text-sm font-semibold text-bad">{msg}</p> : null}
      </div>
      <div className="p-4"><Button disabled={busy || !cat} full kind="primary" onClick={() => void send()} size="xl">{busy ? (photos.length || voice ? t('uploadingMedia') : t('sending')) : cat ? t('send') : t('chooseCategory')}</Button></div>
    </Page>
  )
}
