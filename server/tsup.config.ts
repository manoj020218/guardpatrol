import { defineConfig } from 'tsup'

// One bundled file for the VPS; @jgp/shared is TypeScript source, so it is bundled in.
export default defineConfig({
  entry: ['src/server.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node20',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  noExternal: ['@jgp/shared'],
})
