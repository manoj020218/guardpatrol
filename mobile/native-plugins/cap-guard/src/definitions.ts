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

/** Rejects with code: PERMISSION_DENIED | LOCATION_OFF | TIMEOUT */
export interface GuardDevicePlugin {
  getDevice(): Promise<DeviceInfo>
  getFix(options?: FixOptions): Promise<GpsFix>
  /** Cheap: reads settings only, never turns the GPS radio on. */
  getStatus(): Promise<GpsStatus>
}
