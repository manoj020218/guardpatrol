import { registerPlugin } from '@capacitor/core'
import type { GuardDevicePlugin } from './definitions'

export const GuardDevice = registerPlugin<GuardDevicePlugin>('GuardDevice', {
  web: () => import('./web').then((m) => new m.GuardDeviceWeb()),
})
export * from './definitions'
