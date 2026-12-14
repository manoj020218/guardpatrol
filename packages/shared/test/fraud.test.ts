import { describe, expect, it } from 'vitest'
import { eventTime, pickFaceCheck } from '../src/fraud'

const T = new Date('2026-12-14T22:00:00Z')
const min = (m: number) => m * 60_000

describe('phone clock check (D4)', () => {
  it('monotonic clock gives the real time even when the phone clock was changed', () => {
    // event 30 min before upload by the monotonic clock; the phone clock said 10 min later than real
    const r = eventTime({ at: new Date(T.getTime() - min(20)), elapsed: 1_000_000 }, { sentAt: new Date(T.getTime() + min(10)), sentElapsed: 1_000_000 + min(30) }, T)
    expect(r).toMatchObject({ source: 'monotonic', changed: true })
    expect(r.at.getTime()).toBe(T.getTime() - min(30))
  })
  it('without a monotonic clock the upload-time difference corrects the event', () => {
    const r = eventTime({ at: new Date(T.getTime() + min(5)) }, { sentAt: new Date(T.getTime() + min(10)) }, T)
    expect(r.at.getTime()).toBe(T.getTime() - min(5))
    expect(r.changed).toBe(true)
  })
  it('a correct clock is not flagged; a reboot between event and upload falls back to the clock difference', () => {
    expect(eventTime({ at: new Date(T.getTime() - 5000) }, { sentAt: new Date(T.getTime() + 3000) }, T).changed).toBe(false)
    const r = eventTime({ at: new Date(T.getTime() - min(3)), elapsed: 9_000_000 }, { sentAt: T, sentElapsed: 5000 }, T)
    expect(r).toMatchObject({ source: 'skew', changed: false })
  })
  it('old app: phone time used, never in the future', () => {
    expect(eventTime({ at: new Date(T.getTime() + min(1)) }, {}, T)).toMatchObject({ source: 'phone', at: T })
  })
})

describe('random face check rate (D6)', () => {
  it('appears at the configured rate (±20 %) over simulated rounds', () => {
    // mulberry32, fixed seed; 1000 rounds so ±20 % is far outside normal chance (σ ≈ 1.4 % of the rate at 25 %)
    let a = 42
    const rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
    for (const rate of [0.25, 0.5, 1]) {
      let hits = 0
      for (let i = 0; i < 1000; i++) { const k = pickFaceCheck(rate, 8, rnd); if (k !== null) { hits++; expect(k).toBeGreaterThanOrEqual(0); expect(k).toBeLessThan(8) } }
      expect(Math.abs(hits - rate * 1000)).toBeLessThanOrEqual(rate * 1000 * 0.2)
    }
    expect(pickFaceCheck(0, 8)).toBeNull()
  })
})
