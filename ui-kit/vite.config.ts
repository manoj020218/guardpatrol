import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Relative base: the built kit runs from any folder or sub-path (client review link).
export default defineConfig({ base: './', plugins: [react()] })
