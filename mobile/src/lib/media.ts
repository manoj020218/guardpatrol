/**
 * Incident photos and voice notes, kept small for cheap phones and slow networks.
 * Offline copies live in IndexedDB (blobs), never in Preferences: the queue only holds their keys.
 */
import { INCIDENT_LIMITS } from '@jgp/shared'

/** Camera photo → JPEG, longest side ≤ 1280 px (≤ 1024 if still too big). Typically 120–300 kB. */
export async function compressPhoto(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = () => reject(new Error('Not an image'))
      i.src = url
    })
    for (const [side, q] of [[1280, 0.7], [1024, 0.6], [800, 0.5]] as const) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight))
      const c = document.createElement('canvas')
      c.width = Math.round(img.naturalWidth * k)
      c.height = Math.round(img.naturalHeight * k)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', q))
      c.width = 0; c.height = 0 // free the bitmap at once on low-memory phones
      if (blob && blob.size <= INCIDENT_LIMITS.photoBytes) return blob
    }
    throw new Error('Photo too big')
  } finally { URL.revokeObjectURL(url) }
}

export type Recording = { blob: Blob; mime: string; durationSec: number }

/** Voice note: Opus in WebM at 24 kbit/s (~180 kB a minute); stops by itself after 60 s. */
export async function startRecording(onAutoStop: (r: Recording) => void): Promise<() => Promise<Recording>> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'].find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) ?? ''
  const rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 24_000 })
  const chunks: Blob[] = []
  const started = Date.now()
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }
  let done: Promise<Recording> | null = null
  const stop = () => {
    done ??= new Promise<Recording>((resolve) => {
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        const type = (rec.mimeType || mime || 'audio/webm').split(';')[0]!
        resolve({ blob: new Blob(chunks, { type }), mime: type, durationSec: Math.round((Date.now() - started) / 1000) })
      }
      if (rec.state !== 'inactive') rec.stop()
    })
    return done
  }
  const timer = setTimeout(() => { void stop().then(onAutoStop) }, INCIDENT_LIMITS.voiceSec * 1000)
  rec.start(1000)
  return async () => { clearTimeout(timer); return stop() }
}

export const toBase64 = (b: Blob) => new Promise<string>((resolve, reject) => {
  const fr = new FileReader()
  fr.onload = () => resolve(String(fr.result).split(',')[1] ?? '')
  fr.onerror = () => reject(fr.error)
  fr.readAsDataURL(b)
})

/* ── IndexedDB blob store for offline incidents ── */
const db = () => new Promise<IDBDatabase>((resolve, reject) => {
  const r = indexedDB.open('jgp-media', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('media')
  r.onsuccess = () => resolve(r.result)
  r.onerror = () => reject(r.error)
})
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db()
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(d.transaction('media', mode).objectStore('media'))
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  } finally { d.close() }
}
export const putBlob = (key: string, b: Blob) => tx('readwrite', (s) => s.put(b, key))
export const getBlob = (key: string) => tx<Blob | undefined>('readonly', (s) => s.get(key))
export const dropBlob = (key: string) => tx('readwrite', (s) => s.delete(key))
