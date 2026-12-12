import type { Tone } from '@jgp/shared'

/** Tailwind classes for each status tone (colour = meaning only). */
export const TONE_CLASS: Record<Tone, { badge: string; dot: string; text: string; soft: string; solid: string }> = {
  ok: { badge: 'bg-ok-soft text-ok', dot: 'bg-ok', text: 'text-ok', soft: 'bg-ok-soft', solid: 'bg-ok text-white' },
  warn: { badge: 'bg-warn-soft text-warn', dot: 'bg-warn', text: 'text-warn', soft: 'bg-warn-soft', solid: 'bg-warn text-white' },
  bad: { badge: 'bg-bad-soft text-bad', dot: 'bg-bad', text: 'text-bad', soft: 'bg-bad-soft', solid: 'bg-bad text-white' },
  info: { badge: 'bg-info-soft text-info', dot: 'bg-info', text: 'text-info', soft: 'bg-info-soft', solid: 'bg-info text-white' },
  review: { badge: 'bg-review-soft text-review', dot: 'bg-review', text: 'text-review', soft: 'bg-review-soft', solid: 'bg-review text-white' },
  idle: { badge: 'bg-idle-soft text-idle', dot: 'bg-idle', text: 'text-idle', soft: 'bg-idle-soft', solid: 'bg-idle text-white' },
}
