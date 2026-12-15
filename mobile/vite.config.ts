import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import pkg from './package.json' with { type: 'json' }

// Bundled into the APK (relative base). In browser development /api goes to the local API server.
export default defineConfig({
  base: './',
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  // Cheap phones often run an old Android System WebView: compile modern syntax down for Chrome 70+.
  build: { target: ['es2018', 'chrome70'] },
  server: {
    port: 5176,
    proxy: { '/api': 'http://127.0.0.1:3030' },
    // Windows: watching the Gradle folders holds handles open and breaks the Android build / cap sync.
    watch: { ignored: ['**/android/**', '**/native-plugins/**'] },
  },
})
