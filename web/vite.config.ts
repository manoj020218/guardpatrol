import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Served at guardpatrol.iotsoft.in/app/ ; in development /api goes to the local API server.
export default defineConfig({
  base: '/app/',
  plugins: [react()],
  server: { port: 5175, proxy: { '/api': 'http://127.0.0.1:3030' } },
})
