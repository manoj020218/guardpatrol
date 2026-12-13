import type { CapacitorConfig } from '@capacitor/cli'

/**
 * JGP_LOCAL=1 builds a test APK that talks to a plain-http API on the LAN / emulator
 * (WebView origin http://localhost, cleartext allowed). Release builds use https only.
 */
const local = process.env.JGP_LOCAL === '1'

const config: CapacitorConfig = {
  appId: 'in.iotsoft.guardpatrol',
  appName: 'Guard Patrol',
  webDir: 'dist',
  server: local ? { androidScheme: 'http', cleartext: true } : { androidScheme: 'https' },
  android: { allowMixedContent: false },
}

export default config
