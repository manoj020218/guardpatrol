import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Relative base: the built page runs from any host or folder (guardpatrol.iotsoft.in/ or a preview link).
export default defineConfig({ base: './', plugins: [react()] })
