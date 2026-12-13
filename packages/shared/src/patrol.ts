/**
 * M3 patrol rules, shared by server and phone (the phone uses them offline in M4).
 * - Schedule → round times for ONE shift date (a night window belongs to the date it starts, C3).
 * - Round status from scans (C6).
 * - Scan checks in the fixed order: QR → GPS accuracy → radius → order / speed (C4, C5).
 */
import { distanceM, type GpsFix } from './geo'
import { addDays, instantOf, weekdayOf } from './attendance'
import type { PatrolStatus } from './status'

export type RouteSchedule = {
  /** Window HH:MM. end ≤ start = ends next day. start = end = 24 h. */
  start: string
  end: string
  /** Every N minutes from start (null = use `times`). */
  everyMin: number | null
  /** Custom round times HH:MM inside the window (used when everyMin is null). */
  times: string[]
  /** Start this much before / after the round time without being late. */
  graceMin: number
  /** Round faster than this = flagged FAST_SCAN. */
  minMin: number
  /** Round must be finished within this (plus grace) or it is partial / missed. */
  maxMin: number
  /** Weekdays (0 = Sun) the window starts on; empty = every day. */
  days: number[]
  /** Surprise rounds per window at random times (same times on every server run). */
  randomExtra: number
}

export const DEFAULT_SCHEDULE: RouteSchedule = { start: '22:00', end: '06:00', everyMin: 60, times: [], graceMin: 10, minMin: 5, maxMin: 45, days: [], randomExtra: 0 }

export type PlannedRound = { dueAt: Date; random: boolean }

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/
const minOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))

export function scheduleError(s: RouteSchedule): string | null {
  if (!HHMM.test(s.start) || !HHMM.test(s.end)) return 'Window times must be HH:MM'
  if (s.everyMin == null && s.times.length === 0) return 'Give "repeat every" or at least one round time'
  if (s.everyMin != null && (s.everyMin < 15 || s.everyMin > 720)) return 'Repeat every 15 minutes to 12 hours'
  if (s.times.some((t) => !HHMM.test(t))) return 'Round times must be HH:MM'
  if (s.maxMin < 5 || s.maxMin > 360) return 'Round duration must be 5 minutes to 6 hours'
  if (s.minMin < 0 || s.minMin >= s.maxMin) return 'Minimum duration must be less than the maximum'
  if (s.graceMin < 0 || s.graceMin > 120) return 'Grace must be 0–120 minutes'
  if (s.randomExtra < 0 || s.randomExtra > 6) return 'Random rounds: 0–6'
  return null
}

/** Small deterministic PRNG so the random rounds of a night never change between job runs. */
function seeded(seed: string): () => number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Window of one shift date as instants. */
export function scheduleWindow(date: string, s: Pick<RouteSchedule, 'start' | 'end'>, timeZone: string): { from: Date; to: Date } {
  const from = instantOf(date, s.start, timeZone)
  const to = minOf(s.end) > minOf(s.start) ? instantOf(date, s.end, timeZone) : instantOf(addDays(date, 1), s.end, timeZone)
  return { from, to }
}

/** All rounds of one shift date (sorted). `seed` = route id, so random times differ per route. */
export function planRounds(date: string, s: RouteSchedule, timeZone: string, seed: string): PlannedRound[] {
  if (s.days.length && !s.days.includes(weekdayOf(date))) return []
  const { from, to } = scheduleWindow(date, s, timeZone)
  const out: PlannedRound[] = []
  if (s.everyMin) {
    for (let t = from.getTime(); t < to.getTime(); t += s.everyMin * 60_000) out.push({ dueAt: new Date(t), random: false })
  } else {
    for (const hhmm of [...new Set(s.times)]) {
      const day = minOf(hhmm) >= minOf(s.start) ? date : addDays(date, 1)
      const at = instantOf(day, hhmm, timeZone)
      if (at >= from && at < to) out.push({ dueAt: at, random: false })
    }
  }
  if (s.randomExtra > 0) {
    const rnd = seeded(`${seed}|${date}`)
    const span = to.getTime() - s.maxMin * 60_000 - from.getTime()
    const taken = new Set(out.map((r) => r.dueAt.getTime()))
    for (let i = 0, tries = 0; i < s.randomExtra && span > 0 && tries < 50; tries++) {
      const t = from.getTime() + Math.floor((rnd() * span) / 60_000) * 60_000
      if ([...taken].some((x) => Math.abs(x - t) < 10 * 60_000)) continue
      taken.add(t)
      out.push({ dueAt: new Date(t), random: true })
      i++
    }
  }
  return out.sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())
}

export type RoundTimes = { dueAt: Date; graceMin: number; maxMin: number }
export const opensAt = (r: RoundTimes) => new Date(r.dueAt.getTime() - r.graceMin * 60_000)
export const lateAfter = (r: RoundTimes) => new Date(r.dueAt.getTime() + r.graceMin * 60_000)
export const endsAt = (r: RoundTimes) => new Date(r.dueAt.getTime() + (r.maxMin + r.graceMin) * 60_000)
export const isOpen = (r: RoundTimes, now: Date) => now >= opensAt(r) && now <= endsAt(r)

/**
 * Status of a round. completed / late = every mandatory checkpoint verified in time
 * (late = started after due + grace). After the end: some scans → partial, none → missed.
 */
export function roundStatus(r: RoundTimes & { mandatory: string[]; verified: string[]; firstScanAt: Date | null }, now: Date): PatrolStatus {
  const done = r.mandatory.every((id) => r.verified.includes(id))
  if (done && r.firstScanAt) return r.firstScanAt > lateAfter(r) ? 'late' : 'completed'
  if (now > endsAt(r)) return r.verified.length ? 'partial' : 'missed'
  return r.verified.length ? 'in_progress' : 'scheduled'
}

/** QR token: `JGP1.<code>.<random>` — the code helps a human, the random part is the secret (C1). */
export const TOKEN_RE = /^JGP1\.([A-Z0-9-]{1,12})\.([A-Za-z0-9_-]{16,40})$/
export const CODE_RE = /^[A-Z0-9-]{1,12}$/

export type ScanOutcome =
  | { kind: 'ok'; distanceM: number; flags: string[] }
  | { kind: 'weak'; distanceM: number; needAcc: number }
  | { kind: 'far'; distanceM: number; allowedM: number }
  | { kind: 'mock' }

/**
 * GPS part of the scan check (after the QR is known good). Indoor checkpoints: GPS is
 * recorded but never blocks (basements). A fix that is weak is NOT "out of range" (kit 8c).
 */
export function checkScanGps(fix: GpsFix, cp: { lat: number; lng: number; radiusM: number; indoor: boolean }, minAccuracyM: number): ScanOutcome {
  if (fix.mock) return { kind: 'mock' }
  const d = Math.round(distanceM(fix, cp))
  if (cp.indoor) return { kind: 'ok', distanceM: d, flags: fix.acc > minAccuracyM || d > cp.radiusM ? ['INDOOR_GPS_SKIPPED'] : [] }
  if (fix.acc > minAccuracyM) return { kind: 'weak', distanceM: d, needAcc: minAccuracyM }
  if (d > cp.radiusM) return { kind: 'far', distanceM: d, allowedM: cp.radiusM }
  return { kind: 'ok', distanceM: d, flags: [] }
}

/** Walking / running guard: faster than this between two checkpoints is flagged. */
export const MAX_SPEED_MPS = 8

/** Order + speed flags for a verified scan (signals for the supervisor, not refusals). */
export function sequenceFlags(p: {
  ordered: boolean
  stops: Array<{ id: string; mandatory: boolean }>
  verified: string[]
  cpId: string
  prev: { at: Date; lat: number; lng: number } | null
  at: Date
  here: { lat: number; lng: number }
}): string[] {
  const flags: string[] = []
  if (p.ordered) {
    const expected = p.stops.find((s) => !p.verified.includes(s.id))
    if (expected && expected.id !== p.cpId) flags.push('OUT_OF_SEQUENCE')
  }
  if (p.prev) {
    const sec = (p.at.getTime() - p.prev.at.getTime()) / 1000
    const m = distanceM(p.prev, p.here)
    if (m > 30 && (sec <= 0 || m / sec > MAX_SPEED_MPS)) flags.push('IMPOSSIBLE_TRAVEL')
  }
  return flags
}
