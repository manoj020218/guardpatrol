export interface DeviceInfo {
  /** Settings.Secure.ANDROID_ID — stable per app signing key + phone, survives reinstall. */
  deviceUid: string
  model: string
  androidVersion: string
}

export interface GpsFix {
  lat: number
  lng: number
  /** metres, 68 % confidence */
  acc: number
  /** true when Android marks the location as coming from a mock-location app */
  mock: boolean
  /** fix time, ISO */
  at: string
}

export interface GpsStatus {
  /** phone's Location switch */
  locationOn: boolean
  permission: 'granted' | 'denied' | 'prompt'
}

export interface FixOptions {
  /** give up after this long (default 20000 ms) */
  timeoutMs?: number
}

export interface ScanOptions {
  /** big line at the top, e.g. "Point the camera at the checkpoint QR" */
  hint?: string
  /** amber line under it, e.g. "Next: KT2-04 · DG Set Room" */
  sub?: string
  cancelLabel?: string
  torchLabel?: string
  /** close by itself after this long (default 60000 ms) */
  timeoutMs?: number
}

/** Rejects with code: PERMISSION_DENIED | LOCATION_OFF | TIMEOUT (scanQr also CANCELLED | CAMERA_ERROR) */
export interface GuardDevicePlugin {
  getDevice(): Promise<DeviceInfo>
  getFix(options?: FixOptions): Promise<GpsFix>
  /** Cheap: reads settings only, never turns the GPS radio on. */
  getStatus(): Promise<GpsStatus>
  /** Live camera QR scan — camera only, no gallery. */
  scanQr(options?: ScanOptions): Promise<{ value: string }>
  /** Supervisor phone: ring on SOS even with the app closed / after reboot. baseUrl like https://host/api */
  startSosWatch(options: { baseUrl: string; token: string }): Promise<SosWatchStatus>
  stopSosWatch(): Promise<void>
  /** Monotonic clock in ms since boot (cannot be changed by the user) + wall clock. */
  clock(): Promise<{ elapsed: number; wall: number }>
  /** Guard on duty: full-volume wake-up alarm when a round is pending + phone-off watch. */
  startDutyWatch(options: { baseUrl: string; token: string }): Promise<void>
  stopDutyWatch(): Promise<void>
  dutyWatchOn(): Promise<{ on: boolean; running: boolean }>
  sosWatchStatus(): Promise<SosWatchStatus>
  /** Opens the battery-optimisation (or, with fullScreen, the full-screen alarm) permission screen. */
  allowBackground(options?: { fullScreen?: boolean }): Promise<void>
  /** Opens the phone maker's Autostart page (Xiaomi, Oppo, Vivo…); makerPage false = app settings opened instead. */
  openAutostart(): Promise<{ makerPage: boolean }>
  /** tel: / whatsapp: / https: link handed to Android. */
  openUrl(options: { url: string }): Promise<void>
  /** Beeps, then speaks the text (lang 'hi' | 'en'). For the site / shift change alert. */
  announce(options: { text: string; lang: 'hi' | 'en' }): Promise<void>
}

export interface SosWatchStatus {
  on: boolean
  /** Phone maker blocks restarts after a swipe unless Autostart is allowed (cannot be read, only opened). */
  needsAutostart?: boolean
  maker?: string
  running: boolean
  /** ms epoch of the last answer from the server (0 = none yet) */
  lastOkAt: number
  batteryFree: boolean
  notifications: boolean
  fullScreen: boolean
}
