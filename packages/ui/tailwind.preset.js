// Tailwind preset shared by ui-kit, web and mobile. Each app adds its own `content`
// list, which must also include the ui package sources (../packages/ui/src).
/** @type {import('tailwindcss').Config} */
// Jenix Guard Patrol tokens. Navy = brand, amber = action/accent.
// Status colours carry MEANING only (never decoration) — see @jgp/shared status.ts.
export default {
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        navy: { DEFAULT: '#16233F', 50: '#EEF1F7', 100: '#D9DFEC', 600: '#24375F', 700: '#1C2B4C', 800: '#16233F', 900: '#0E172B' },
        amber: { DEFAULT: '#F5A623', 50: '#FEF6E7', 100: '#FDE9C2', 500: '#F5A623', 600: '#D98A0B', 700: '#B06F06' },
        ok: { DEFAULT: '#16A34A', soft: '#DCFCE7' },
        warn: { DEFAULT: '#D97706', soft: '#FEF3C7' },
        bad: { DEFAULT: '#DC2626', soft: '#FEE2E2' },
        info: { DEFAULT: '#2563EB', soft: '#DBEAFE' },
        review: { DEFAULT: '#7C3AED', soft: '#EDE9FE' },
        idle: { DEFAULT: '#64748B', soft: '#F1F5F9' },
        page: '#F4F6FA',
        line: '#E3E8EF',
      },
      fontFamily: { sans: ['Inter', 'Noto Sans Devanagari', 'system-ui', 'sans-serif'] },
      borderRadius: { '2xl': '1rem', '3xl': '1.5rem' },
      boxShadow: { card: '0 1px 2px rgba(16,24,40,.05), 0 8px 24px -12px rgba(16,24,40,.18)' },
    },
  },
  plugins: [],
}
