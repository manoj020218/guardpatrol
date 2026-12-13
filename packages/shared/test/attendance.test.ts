import { describe, expect, it } from 'vitest'
import { DEFAULT_RULES, computeDay, daysOfMonth, hours2dp, instantOf, localParts, shiftError, summarize, tzOffsetMin, type ShiftRule } from '../src/attendance'

const IST = 'Asia/Kolkata'
const at = (date: string, hhmm: string) => instantOf(date, hhmm, IST).toISOString()
const day: ShiftRule = { name: 'Day', start: '08:00', end: '20:00', breakMin: 0, weeklyOff: [0] }
const night: ShiftRule = { name: 'Night', start: '22:00', end: '06:00', breakMin: 30, weeklyOff: [] }

describe('time helpers', () => {
  it('IST offset and local parts', () => {
    expect(tzOffsetMin(IST, new Date('2026-12-01T00:00:00Z'))).toBe(330)
    expect(at('2026-12-01', '08:00')).toBe('2026-12-01T02:30:00.000Z')
    expect(localParts(new Date('2026-12-01T20:30:00Z'), IST)).toEqual({ date: '2026-12-02', time: '02:00' })
  })
  it('DST zone (London summer) resolves to the right instant', () => {
    expect(instantOf('2026-07-01', '09:00', 'Europe/London').toISOString()).toBe('2026-07-01T08:00:00.000Z')
  })
  it('month days + hours rounding', () => {
    expect(daysOfMonth('2026-02')).toHaveLength(28)
    expect(hours2dp(125)).toBe(2.08)
  })
})

describe('computeDay', () => {
  it('on time, full shift → present, OT after 8h30', () => {
    const d = computeDay({ date: '2026-12-01', duties: [{ inAt: at('2026-12-01', '08:05'), outAt: at('2026-12-01', '20:00') }], shift: day })!
    expect(d.status).toBe('present')
    expect(d.netMin).toBe(715)
    expect(d.otMin).toBe(715 - DEFAULT_RULES.otAfterMin)
    expect(d.lateMin).toBe(0)
  })
  it('late beyond grace → L with minutes from shift start; early leave counted', () => {
    const d = computeDay({ date: '2026-12-01', duties: [{ inAt: at('2026-12-01', '08:25'), outAt: at('2026-12-01', '19:30') }], shift: day })!
    expect(d.status).toBe('late')
    expect(d.lateMin).toBe(25)
    expect(d.earlyMin).toBe(30)
  })
  it('B7: night shift 22:00–06:00 is one day dated the start, break deducted, not late', () => {
    const d = computeDay({ date: '2026-12-01', duties: [{ inAt: at('2026-12-01', '21:55'), outAt: at('2026-12-02', '06:02') }], shift: night })!
    expect(d.status).toBe('present')
    expect(d.grossMin).toBe(487)
    expect(d.netMin).toBe(457)
    expect(d.earlyMin).toBe(0)
  })
  it('night shift leaving at 05:00 is early by 60', () => {
    const d = computeDay({ date: '2026-12-01', duties: [{ inAt: at('2026-12-01', '22:00'), outAt: at('2026-12-02', '05:00') }], shift: night })!
    expect(d.earlyMin).toBe(60)
  })
  it('short day → half day', () => {
    const d = computeDay({ date: '2026-12-01', duties: [{ inAt: at('2026-12-01', '08:00'), outAt: at('2026-12-01', '11:00') }], shift: day })!
    expect(d.status).toBe('half_day')
  })
  it('two duties in one day are added; first in / last out', () => {
    const d = computeDay({ date: '2026-12-01', duties: [{ inAt: at('2026-12-01', '14:00'), outAt: at('2026-12-01', '20:00') }, { inAt: at('2026-12-01', '08:00'), outAt: at('2026-12-01', '12:00') }], shift: day })!
    expect(d.netMin).toBe(600)
    expect(d.inAt).toBe(at('2026-12-01', '08:00'))
  })
  it('old open duty → incomplete; no duty → absent / weekly off / holiday / leave; future omitted', () => {
    expect(computeDay({ date: '2026-12-01', duties: [{ inAt: at('2026-12-01', '08:00') }], shift: day })!.status).toBe('incomplete')
    expect(computeDay({ date: '2026-12-01', duties: [], shift: day })!.status).toBe('absent')
    expect(computeDay({ date: '2026-12-06', duties: [], shift: day })!.status).toBe('weekly_off') // Sunday
    expect(computeDay({ date: '2026-12-01', duties: [], shift: day, holidayName: 'Fest' })!.status).toBe('holiday')
    expect(computeDay({ date: '2026-12-01', duties: [], shift: day, leave: true })!.status).toBe('leave')
    expect(computeDay({ date: '2026-12-20', duties: [], shift: day, today: '2026-12-13' })).toBeNull()
  })
  it('work on weekly off is present, never late', () => {
    const d = computeDay({ date: '2026-12-06', duties: [{ inAt: at('2026-12-06', '09:00'), outAt: at('2026-12-06', '20:00') }], shift: day })!
    expect(d.status).toBe('present')
    expect(d.offDayWorked).toBe(true)
    expect(d.lateMin).toBe(0)
  })
})

describe('summarize + validation', () => {
  it('counts', () => {
    const days = ['2026-12-01', '2026-12-02', '2026-12-03'].map((date, i) =>
      computeDay({ date, shift: day, duties: i === 2 ? [] : [{ inAt: at(date, i ? '08:30' : '08:00'), outAt: at(date, i ? '12:00' : '20:00') }] })!,
    )
    const s = summarize(days)
    expect(s).toMatchObject({ present: 1, halfDays: 1, absent: 1, dutyDays: 1.5 })
  })
  it('shiftError', () => {
    expect(shiftError({ name: 'X', start: '08:00', end: '08:00' })).toMatch(/same/)
    expect(shiftError({ name: 'X', start: '8:00', end: '20:00' })).toMatch(/HH:MM/)
    expect(shiftError({ name: 'X', start: '22:00', end: '06:00', breakMin: 30, weeklyOff: [0] })).toBeNull()
  })
})
