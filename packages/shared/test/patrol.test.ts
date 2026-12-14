import { describe, expect, it } from 'vitest'
import { DEFAULT_SCHEDULE, checkScanGps, endsAt, planRounds, roundStatus, scheduleError, sequenceFlags, TOKEN_RE, type RouteSchedule } from '../src'

const TZ = 'Asia/Kolkata'
const hm = (d: Date) => d.toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false })
const day = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: TZ })
const S = (p: Partial<RouteSchedule>): RouteSchedule => ({ ...DEFAULT_SCHEDULE, ...p })

describe('planRounds (C3)', () => {
  it('every 60 min 22:00–06:00 → 8 rounds, all on the start date shift', () => {
    const r = planRounds('2026-12-12', S({}), TZ, 'route1')
    expect(r.map((x) => hm(x.dueAt))).toEqual(['22:00', '23:00', '00:00', '01:00', '02:00', '03:00', '04:00', '05:00'])
    expect(day(r[0]!.dueAt)).toBe('2026-12-12')
    expect(day(r[7]!.dueAt)).toBe('2026-12-13')
  })
  it('+2 random rounds: 10 rounds, inside the window, ≥10 min from others, same every run', () => {
    const a = planRounds('2026-12-12', S({ randomExtra: 2 }), TZ, 'route1')
    const b = planRounds('2026-12-12', S({ randomExtra: 2 }), TZ, 'route1')
    expect(a).toHaveLength(10)
    expect(a.filter((x) => x.random)).toHaveLength(2)
    expect(a.map((x) => x.dueAt.getTime())).toEqual(b.map((x) => x.dueAt.getTime()))
    const t = a.map((x) => x.dueAt.getTime())
    for (let i = 1; i < t.length; i++) expect(t[i]! - t[i - 1]!).toBeGreaterThanOrEqual(10 * 60_000)
    expect(planRounds('2026-12-13', S({ randomExtra: 2 }), TZ, 'route1').filter((x) => x.random).map((x) => hm(x.dueAt))).not.toEqual(a.filter((x) => x.random).map((x) => hm(x.dueAt)))
  })
  it('custom times across midnight; weekdays; day window', () => {
    expect(planRounds('2026-12-12', S({ everyMin: null, times: ['23:30', '02:15', '12:00'] }), TZ, 'r').map((x) => `${day(x.dueAt)} ${hm(x.dueAt)}`)).toEqual(['2026-12-12 23:30', '2026-12-13 02:15'])
    expect(planRounds('2026-12-13', S({ days: [6] }), TZ, 'r')).toHaveLength(0) // 13 Dec 2026 is a Sunday
    expect(planRounds('2026-12-12', S({ start: '08:00', end: '20:00', everyMin: 120 }), TZ, 'r')).toHaveLength(6)
    expect(scheduleError(S({ everyMin: 5 }))).toMatch(/15 minutes/)
  })
})

describe('roundStatus (C6)', () => {
  const dueAt = new Date('2026-12-12T16:30:00Z') // 22:00 IST
  const r = { dueAt, graceMin: 10, maxMin: 45, mandatory: ['a', 'b'] }
  const at = (min: number) => new Date(dueAt.getTime() + min * 60_000)
  it('scheduled → in progress → completed / late / partial / missed', () => {
    expect(roundStatus({ ...r, verified: [], firstScanAt: null }, at(1))).toBe('scheduled')
    expect(roundStatus({ ...r, verified: ['a'], firstScanAt: at(2) }, at(5))).toBe('in_progress')
    expect(roundStatus({ ...r, verified: ['a', 'b'], firstScanAt: at(2) }, at(9))).toBe('completed')
    expect(roundStatus({ ...r, verified: ['b', 'a'], firstScanAt: at(12) }, at(20))).toBe('late')
    expect(roundStatus({ ...r, verified: ['a'], firstScanAt: at(2) }, at(56))).toBe('partial')
    expect(roundStatus({ ...r, verified: [], firstScanAt: null }, at(56))).toBe('missed')
    expect(endsAt(r).getTime()).toBe(at(55).getTime())
  })
})

describe('scan checks (C4, C5)', () => {
  const cp = { lat: 25.1, lng: 75.8, radiusM: 20, indoor: false }
  it('weak GPS is not "too far"; far; ok; mock; indoor never blocks', () => {
    expect(checkScanGps({ lat: 25.1, lng: 75.801, acc: 85 }, cp, 30).kind).toBe('weak')
    expect(checkScanGps({ lat: 25.1, lng: 75.8006, acc: 8 }, cp, 30)).toMatchObject({ kind: 'far', allowedM: 20 })
    expect(checkScanGps({ lat: 25.10005, lng: 75.8, acc: 8 }, cp, 30)).toMatchObject({ kind: 'ok', distanceM: 6 })
    expect(checkScanGps({ lat: 25.1, lng: 75.8, acc: 5, mock: true }, cp, 30).kind).toBe('mock')
    expect(checkScanGps({ lat: 25.1, lng: 75.801, acc: 90 }, { ...cp, indoor: true }, 30)).toMatchObject({ kind: 'ok', flags: ['INDOOR_GPS_SKIPPED'] })
  })
  it('fixed order flags a skipped checkpoint; any order does not; impossible travel', () => {
    const base = { stops: [{ id: 'a', mandatory: true }, { id: 'b', mandatory: true }], verified: [], prev: null, at: new Date(), here: cp }
    expect(sequenceFlags({ ...base, ordered: true, cpId: 'b' })).toEqual(['OUT_OF_SEQUENCE'])
    expect(sequenceFlags({ ...base, ordered: false, cpId: 'b' })).toEqual([])
    expect(sequenceFlags({ ...base, ordered: true, cpId: 'a' })).toEqual([])
    expect(sequenceFlags({ ...base, ordered: false, cpId: 'b', prev: { at: new Date(Date.now() - 10_000), lat: 25.11, lng: 75.8 } })).toEqual(['IMPOSSIBLE_TRAVEL'])
  })
  it('token format', () => {
    expect(TOKEN_RE.test('JGP1.KT2-04.Zx8_k2Lq0pQ9aB3cD4eF5g')).toBe(true)
    expect(TOKEN_RE.test('https://evil.example/JGP1.KT2-04.x')).toBe(false)
  })
})

import { canMove } from '../src'
describe('incident lifecycle (E5)', () => {
  it('forward, skip, reopen from resolved; closed is final', () => {
    expect(canMove('open', 'acknowledged')).toBe(true)
    expect(canMove('open', 'resolved')).toBe(true)
    expect(canMove('investigating', 'open')).toBe(false)
    expect(canMove('resolved', 'investigating')).toBe(true)
    expect(canMove('closed', 'investigating')).toBe(false)
  })
})
