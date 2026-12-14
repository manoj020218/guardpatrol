import { Capacitor } from '@capacitor/core'
import { FaceLiveness } from '@jgp/cap-face-liveness'
import { GuardDevice, type GpsFix } from '@jgp/cap-guard'
import { FACE_DIM, normalise } from '@jgp/shared'

export const isNative = Capacitor.isNativePlatform()
export const getDevice = () => GuardDevice.getDevice()
/** D4: phone's monotonic clock (ms since boot); null in the browser. Sent with events and on every upload. */
export const monoNow = async (): Promise<number | null> => {
  if (!isNative) return null
  try { return (await GuardDevice.clock()).elapsed } catch { return null }
}
export const getGpsStatus = () => GuardDevice.getStatus().catch(() => null)
/** Live camera QR scan (native screen; camera only, no gallery). */
export const scanQr = (o: { hint?: string; sub?: string; cancelLabel?: string; torchLabel?: string; timeoutMs?: number }) => GuardDevice.scanQr(o)
export const getFix = async (): Promise<GpsFix> => {
  // Browser development only: a test location set in localStorage (jgp.devFix = {"lat":..,"lng":..,"acc":..}).
  const dev = !isNative && import.meta.env.DEV ? localStorage.getItem('jgp.devFix') : null
  if (dev) return { mock: false, at: new Date().toISOString(), ...(JSON.parse(dev) as { lat: number; lng: number; acc: number }) }
  return GuardDevice.getFix({ timeoutMs: 20_000 })
}

export type FaceResult = { embedding: number[]; thumbnails?: string[] }

/**
 * Native EdgeFolio face screen (liveness + MobileFaceNet). In browser development only, a fixed
 * simulated face is returned so the screens can be exercised without a phone.
 */
export async function captureFace(opts: { reference?: number[]; enrol?: boolean; lang: 'en' | 'hi' }): Promise<FaceResult> {
  if (isNative) {
    return FaceLiveness.capture({ timeoutMs: opts.enrol ? 45_000 : 40_000, language: opts.lang, ...(opts.reference ? { referenceEmbedding: opts.reference } : {}), ...(opts.enrol ? { thumbnails: true } : {}) })
  }
  if (!import.meta.env.DEV) throw Object.assign(new Error('Android only'), { code: 'CANCELLED' })
  const seed = Number(localStorage.getItem('jgp.devFaceSeed') ?? '1')
  return { embedding: normalise(Array.from({ length: FACE_DIM }, (_, i) => Math.sin(i * seed + 1))), ...(opts.enrol ? { thumbnails: [] } : {}) }
}
