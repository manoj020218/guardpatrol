import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { existsSync } from 'node:fs'
import pkg from './package.json' with { type: 'json' }

// Bundled into the APK (relative base). In browser development /api goes to the local API server.
export default defineConfig({
  base: './',
  plugins: [react()],
  // Push only when Firebase is set up (google-services.json in the Android app); without it register() would crash.
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __PUSH__: JSON.stringify(existsSync('android/app/google-services.json')) },
  // Cheap phones often run an old Android System WebView: compile modern syntax down for Chrome 70+.
  build: { target: ['es2018', 'chrome70'] },
  server: {
    port: 5176,
    proxy: { '/api': 'http://127.0.0.1:3030' },
    // Windows: watching the Gradle folders holds handles open and breaks the Android build / cap sync.
    watch: { ignored: ['**/android/**', '**/native-plugins/**'] },
  },
})
