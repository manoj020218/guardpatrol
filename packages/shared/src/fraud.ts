/**
 * M4 fraud / reliability rules shared by the API and the apps. Signals for a supervisor, never verdicts.
 */

/** Phone clock vs server clock: more than this → TIME_CHANGED (ARCHITECTURE D7). */
export const CLOCK_SKEW_MS = 2 * 60_000

/**
 * The real time of an event made on the phone (possibly offline, possibly with a wrong clock).
 * - Best: the phone's monotonic clock (ms since boot) at the event and at upload. It cannot be set by
 *   the user, so the event happened (sentElapsed − elapsed) ms before the server received it.
 * - Else: the phone clock at upload vs server time gives the clock error; the event time is corrected by it.
 * - Old app (neither): the phone's own time is used as it is.
 * changed = the phone said a time more than 2 min away from the real one.
 */
export function eventTime(
  ev: { at: Date; elapsed?: number | null },
  clock: { sentAt?: Date | null; sentElapsed?: number | null },
  serverNow: Date,
): { at: Date; changed: boolean; source: 'monotonic' | 'skew' | 'phone' } {
  let at = ev.at
  let source: 'monotonic' | 'skew' | 'phone' = 'phone'
  if (ev.elapsed != null && clock.sentElapsed != null && clock.sentElapsed >= ev.elapsed) {
    at = new Date(serverNow.getTime() - (clock.sentElapsed - ev.elapsed))
    source = 'monotonic'
  } else if (clock.sentAt && !Number.isNaN(clock.sentAt.getTime())) {
    at = new Date(ev.at.getTime() - (clock.sentAt.getTime() - serverNow.getTime()))
    source = 'skew'
  }
  if (at.getTime() > serverNow.getTime()) at = serverNow
  return { at, changed: Math.abs(ev.at.getTime() - at.getTime()) > CLOCK_SKEW_MS, source }
}

/**
 * Random face check during a round (kit 9): decided once per round at its first scan.
 * With probability `rate` one of the remaining stops (index into `remaining`) gets the check.
 */
export function pickFaceCheck(rate: number, remaining: number, rnd: () => number = Math.random): number | null {
  if (rate <= 0 || remaining <= 0) return null
  if (rnd() >= rate) return null
  return Math.min(remaining - 1, Math.floor(rnd() * remaining))
}

/** Review queue item kinds and decisions. */
export const FLAG_KINDS = ['scan', 'duty', 'round', 'device', 'face'] as const
export type FlagKind = (typeof FLAG_KINDS)[number]
export type FlagDecision = 'accepted' | 'rejected'

/** Flags that are information only (never put in the review queue). */
export const QUIET_FLAGS = new Set(['INDOOR_GPS_SKIPPED', 'NOT_IN_ROUND'])
