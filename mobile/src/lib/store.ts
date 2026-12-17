import { Preferences } from '@capacitor/preferences'

/** Small typed wrapper over Capacitor Preferences (Android SharedPreferences; localStorage in a browser). */
export async function load<T>(key: string): Promise<T | null> {
  const { value } = await Preferences.get({ key })
  if (!value) return null
  try { return JSON.parse(value) as T } catch { return null }
}
export const save = (key: string, value: unknown) => Preferences.set({ key, value: JSON.stringify(value) })
export const drop = (key: string) => Preferences.remove({ key })

export const K = {
  refresh: 'jgp.refresh',
  boot: 'jgp.bootstrap',
  template: 'jgp.faceTemplate',
  queue: 'jgp.queue',
  lang: 'jgp.lang',
  lastLogin: 'jgp.lastLogin',
  patrol: 'jgp.patrol',
  /** supervisor / admin using the phone for the SOS alarm: { name, role } */
  staff: 'jgp.staff',
  /** `at` of the site / shift change the guard already tapped OK on (sent to the server when online). */
  noticeSeen: 'jgp.noticeSeen',
  /** last Firebase push token sent to the server */
  pushToken: 'jgp.pushToken',
} as const
