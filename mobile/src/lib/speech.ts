/**
 * Voice typing for the incident note: the guard speaks, the words appear as text.
 * Ported from SiteMitra (sitework/frontend/android-app/src/utils/speech.js), tested there with site mistris.
 * - Packaged app: @capacitor-community/speech-recognition (Android SpeechRecognizer; the WebView has no Web Speech API).
 * - Browser (dev): Web Speech API.
 * listen() resolves with the final text ('' when nothing was heard) and rejects with
 * Error('denied' | 'unsupported' | <message>).
 */
import { Capacitor } from '@capacitor/core'

type WebSR = new () => {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number
  onresult: (e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void
  onerror: (e: { error: string }) => void; onend: () => void; start: () => void; stop: () => void
}
const isNative = () => Capacitor.isNativePlatform()
const webSR = (): WebSR | undefined => {
  const w = window as unknown as { SpeechRecognition?: WebSR; webkitSpeechRecognition?: WebSR }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

export const speechSupported = (): boolean => isNative() || !!webSR()
export const speechLang = (lang: 'hi' | 'en'): string => (lang === 'en' ? 'en-IN' : 'hi-IN')

let current: { stop: () => void } | null = null
export function stopListening(): void { try { current?.stop() } catch { /* already stopped */ } }

export async function listen(opts: { lang: string; onPartial?: (s: string) => void; maxMs?: number }): Promise<string> {
  stopListening()
  const maxMs = opts.maxMs ?? 15_000
  return isNative() ? listenNative(opts.lang, maxMs) : listenWeb(opts.lang, opts.onPartial, maxMs)
}

async function listenNative(lang: string, maxMs: number): Promise<string> {
  const { SpeechRecognition } = await import('@capacitor-community/speech-recognition')
  const { available } = await SpeechRecognition.available().catch(() => ({ available: false }))
  if (!available) throw new Error('unsupported')
  let perm = await SpeechRecognition.checkPermissions()
  if (perm.speechRecognition !== 'granted') perm = await SpeechRecognition.requestPermissions()
  if (perm.speechRecognition !== 'granted') throw new Error('denied')

  let stopped = false
  const timer = setTimeout(() => { stopped = true; SpeechRecognition.stop().catch(() => {}) }, maxMs)
  current = { stop: () => { stopped = true; void SpeechRecognition.stop().catch(() => {}) } }
  const once = () => SpeechRecognition.start({ language: lang, maxResults: 1, partialResults: false, popup: false })
    .then((r) => (r?.matches?.[0] ?? '').trim())
  // A fresh Android SpeechRecognizer often fails at once with ERROR_CLIENT ("press the mic twice" bug in SiteMitra): retry once.
  const CONNECT_ERR = /client side|didn't understand|busy/i
  const t0 = Date.now()
  try {
    try {
      return await once()
    } catch (e) {
      if (stopped || Date.now() - t0 > 2000 || !CONNECT_ERR.test(String((e as Error)?.message ?? e))) throw e
      await new Promise((r) => setTimeout(r, 350))
      if (stopped) return ''
      return await once()
    }
  } catch (e) {
    const m = String((e as Error)?.message ?? e)
    if (/no match|no speech|didn't understand|client side|busy/i.test(m)) return '' // silence / stopped early
    if (/permission/i.test(m)) throw new Error('denied')
    throw new Error(m)
  } finally {
    clearTimeout(timer)
    current = null
  }
}

function listenWeb(lang: string, onPartial: ((s: string) => void) | undefined, maxMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const SR = webSR()
    if (!SR) { reject(new Error('unsupported')); return }
    const rec = new SR()
    rec.lang = lang; rec.continuous = false; rec.interimResults = true; rec.maxAlternatives = 1
    let finalText = ''
    let done = false
    const finish = (fn: () => void) => { if (done) return; done = true; clearTimeout(timer); current = null; fn() }
    rec.onresult = (e) => {
      let interim = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]!
        if (r.isFinal) finalText += r[0]!.transcript
        else interim = r[0]!.transcript
      }
      onPartial?.((finalText + interim).trim())
    }
    rec.onerror = (ev) => {
      if (ev.error === 'no-speech' || ev.error === 'aborted') return // onend follows
      finish(() => reject(new Error(ev.error === 'not-allowed' ? 'denied' : ev.error)))
    }
    rec.onend = () => finish(() => resolve(finalText.trim()))
    const timer = setTimeout(() => { try { rec.stop() } catch { /* ignore */ } }, maxMs)
    current = { stop: () => { try { rec.stop() } catch { /* ignore */ } } }
    try { rec.start() } catch (e) { finish(() => reject(e as Error)) }
  })
}

/** Which i18n key explains a listen() failure. */
export const speechErrorKey = (e: unknown): 'errMic' | 'errSpeechUnsupported' | 'errSpeechNet' | 'errSpeechAgain' => {
  const m = (e as Error)?.message
  return m === 'denied' ? 'errMic' : m === 'unsupported' ? 'errSpeechUnsupported' : m === 'network' ? 'errSpeechNet' : 'errSpeechAgain'
}
