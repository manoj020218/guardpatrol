import { WebPlugin } from '@capacitor/core'
import type { DeviceInfo, FixOptions, GpsFix, GpsStatus, GuardDevicePlugin, ScanOptions, SosWatchStatus } from './definitions'

/** Browser fallback for development: random id kept in localStorage, browser geolocation (never mock). */
export class GuardDeviceWeb extends WebPlugin implements GuardDevicePlugin {
  async getDevice(): Promise<DeviceInfo> {
    let id = localStorage.getItem('jgp.webDeviceUid')
    if (!id) { id = `web-${crypto.randomUUID()}`; localStorage.setItem('jgp.webDeviceUid', id) }
    return { deviceUid: id, model: 'Browser', androidVersion: '' }
  }
  async getStatus(): Promise<GpsStatus> {
    return { locationOn: Boolean(navigator.geolocation), permission: 'prompt' }
  }
  getFix(options?: FixOptions): Promise<GpsFix> {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) return reject(Object.assign(new Error('No location'), { code: 'LOCATION_OFF' }))
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy), mock: false, at: new Date(p.timestamp).toISOString() }),
        (e) => reject(Object.assign(new Error(e.message), { code: e.code === 1 ? 'PERMISSION_DENIED' : e.code === 3 ? 'TIMEOUT' : 'LOCATION_OFF' })),
        { enableHighAccuracy: true, timeout: options?.timeoutMs ?? 20000, maximumAge: 0 },
      )
    })
  }
  /** Browser development only: a test page sets window.jgpDevScan = async () => '<qr text>'. */
  async scanQr(_options?: ScanOptions): Promise<{ value: string }> {
    const hook = (globalThis as { jgpDevScan?: () => Promise<string | null> }).jgpDevScan
    const value = hook ? await hook() : null
    if (!value) throw Object.assign(new Error('Camera scanner only in the Android app'), { code: hook ? 'CANCELLED' : 'UNAVAILABLE' })
    return { value }
  }
  /** No background alarm in a browser: the supervisor web dashboard rings while it is open. */
  async startSosWatch(): Promise<SosWatchStatus> { return this.sosWatchStatus() }
  async stopSosWatch(): Promise<void> {}
  async clock(): Promise<{ elapsed: number; wall: number }> { throw this.unavailable('Android only') }
  async startDutyWatch(): Promise<void> {}
  async stopDutyWatch(): Promise<void> {}
  async dutyWatchOn(): Promise<{ on: boolean; running: boolean }> { return { on: false, running: false } }
  async sosWatchStatus(): Promise<SosWatchStatus> { return { on: false, running: false, lastOkAt: 0, batteryFree: true, notifications: true, fullScreen: true } }
  async allowBackground(): Promise<void> {}
  async openAutostart(): Promise<{ makerPage: boolean }> { return { makerPage: false } }
  async openUrl({ url }: { url: string }): Promise<void> { window.open(url, '_blank') }
  /** Browser: speech synthesis if the browser has it. */
  async announce(o: { text: string; lang: 'hi' | 'en' }): Promise<void> {
    try { const u = new SpeechSynthesisUtterance(o.text); u.lang = o.lang === 'en' ? 'en-IN' : 'hi-IN'; speechSynthesis.speak(u) } catch { /* no speech */ }
  }
}
