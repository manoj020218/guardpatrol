import preset from '@jgp/ui/tailwind.preset'

/** @type {import('tailwindcss').Config} */
export default {
  presets: [preset],
  // The demo uses the real product screens from the UI kit.
  content: ['./index.html', './src/**/*.{ts,tsx}', '../ui-kit/src/**/*.{ts,tsx}', '../packages/ui/src/**/*.{ts,tsx}'],
}
