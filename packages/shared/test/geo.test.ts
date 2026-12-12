import { describe, expect, it } from 'vitest'
import { averageTemplate, checkGeofence, cosineSimilarity, distanceM, FACE_DIM, localDate } from '../src'

describe('geo', () => {
  it('distance between two points ~111 m per 0.001° latitude', () => {
    expect(Math.round(distanceM({ lat: 26.9, lng: 75.8 }, { lat: 26.901, lng: 75.8 }))).toBe(111)
  })
  it('geofence order: mock → accuracy → radius', () => {
    const site = { lat: 26.9, lng: 75.8, radiusM: 100, minAccuracyM: 30 }
    expect(checkGeofence({ lat: 26.9, lng: 75.8, acc: 5, mock: true }, site)).toMatchObject({ ok: false, code: 'GPS_MOCK' })
    expect(checkGeofence({ lat: 26.9, lng: 75.8, acc: 45 }, site)).toMatchObject({ ok: false, code: 'GPS_WEAK' })
    expect(checkGeofence({ lat: 26.902, lng: 75.8, acc: 10 }, site)).toMatchObject({ ok: false, code: 'OUTSIDE_SITE', distanceM: 222 })
    expect(checkGeofence({ lat: 26.9005, lng: 75.8, acc: 10 }, site)).toMatchObject({ ok: true, distanceM: 56 })
  })
  it('night shift date = local start date in IST', () => {
    expect(localDate(new Date('2026-12-12T18:45:00Z'))).toBe('2026-12-13') // 00:15 IST
    expect(localDate(new Date('2026-12-12T16:30:00Z'))).toBe('2026-12-12') // 22:00 IST
  })
})

describe('face', () => {
  it('average of captures is normalised and matches each capture', () => {
    const a = Array.from({ length: FACE_DIM }, (_, i) => Math.sin(i))
    const b = a.map((x, i) => x + (i % 7 === 0 ? 0.1 : 0))
    const t = averageTemplate([a, b])
    expect(cosineSimilarity(t, t)).toBeCloseTo(1, 6)
  })
})
