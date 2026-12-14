import { describe, expect, it } from 'vitest'
import request from 'supertest'
import { randomUUID } from 'node:crypto'
import { FACE_DIM, TOKEN_RE } from '@jgp/shared'
import { app, newAgency, nextPhone, useDb } from './helpers'
import { closeRounds } from '../src/services/patrol.service'

useDb()

const SITE = { name: 'Kota Textiles Unit 2', lat: 26.9, lng: 75.8, radiusM: 150, minAccuracyM: 30 }
const OTHER = { name: 'Green Valley', lat: 26.95, lng: 75.85, radiusM: 150, minAccuracyM: 30 }
const face = (seed: number) => { const v = Array.from({ length: FACE_DIM }, (_, i) => Math.sin(i * seed + 1)); const n = Math.hypot(...v); return v.map((x) => x / n) }
const AT = (dLat = 0): { lat: number; lng: number; acc: number; mock?: boolean } => ({ lat: 26.9 + dLat, lng: 75.8, acc: 8 })
/** 24 h window, a round every hour → one is always open (opens 10 min early, 55 min long). */
const NOW_HM = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false })
/** One round a day at this minute (IST): exactly one round is open while the test runs, whatever the time. */
const ALL_DAY = { start: '00:00', end: '00:00', everyMin: null, times: [NOW_HM], graceMin: 10, minMin: 0, maxMin: 45, days: [], randomExtra: 0 }

async function setup() {
  const a = await newAgency()
  const site = (await request(app).post('/api/sites').set(a.auth).send(SITE)).body.site
  const other = (await request(app).post('/api/sites').set(a.auth).send(OTHER)).body.site
  const phone = nextPhone()
  const g = (await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name: 'Ramesh Kumar', phone, pin: '4821', siteIds: [site.id] })).body.user
  const deviceUid = `dev-${randomUUID()}`
  const l = await request(app).post('/api/auth/login').send({ login: phone, pin: '4821', deviceUid })
  const gh = { Authorization: `Bearer ${l.body.accessToken}`, 'X-Device-Uid': deviceUid }
  await request(app).post('/api/mobile/face/enrol').set(gh).send({ captures: [face(1)], liveness: 'blink' })
  await request(app).post(`/api/users/${g.id}/face`).set(a.auth).send({ decision: 'approve' })
  const cp = async (siteId: string, code: string, dLat: number, extra: Record<string, unknown> = {}) =>
    (await request(app).post('/api/checkpoints').set(a.auth).send({ siteId, code, name: `Point ${code}`, lat: 26.9 + dLat, lng: 75.8, radiusM: 20, ...extra })).body.checkpoint
  const c1 = await cp(site.id, 'KT2-01', 0)
  const c2 = await cp(site.id, 'KT2-02', 0.0005)
  const c3 = await cp(site.id, 'KT2-03', 0.001, { indoor: true })
  const x1 = await cp(other.id, 'GV-07', 0.05)
  const scan = (token: string, gps = AT(), extra: Record<string, unknown> = {}) =>
    request(app).post('/api/mobile/scans').set(gh).send({ clientId: randomUUID(), token, at: new Date().toISOString(), gps, ...extra })
  const onDuty = () => request(app).post('/api/mobile/duty/checkin').set(gh).send({ clientEventId: randomUUID(), at: new Date().toISOString(), gps: AT(), faceScore: 90 })
  return { a, site, other, g, gh, c1, c2, c3, x1, scan, onDuty }
}

describe('checkpoints + QR tokens (C1)', () => {
  it('token is opaque; only the admin gets it; replace kills the old label; revoke blocks', async () => {
    const { a, site, c1, scan, onDuty } = await setup()
    expect(c1.token).toMatch(TOKEN_RE)
    expect(c1.token.split('.')[1]).toBe('KT2-01')
    expect(c1.token).not.toContain('Kota')
    expect((await request(app).post('/api/checkpoints').set(a.auth).send({ siteId: site.id, code: 'kt2-01', name: 'Again', lat: 26.9, lng: 75.8 })).body.code).toBe('CODE_TAKEN')
    const list = (await request(app).get(`/api/checkpoints?siteId=${site.id}`).set(a.auth)).body
    expect(list).toMatchObject({ used: 4, limit: 100 })
    await onDuty()
    const old = c1.token
    const fresh = (await request(app).post(`/api/checkpoints/${c1.id}/replace`).set(a.auth)).body.checkpoint
    expect(fresh).toMatchObject({ version: 2 })
    expect((await scan(old)).body).toMatchObject({ result: 'wrong', reason: 'REVOKED_QR' })
    expect((await scan(fresh.token)).body.result).toBe('ok')
    await request(app).post(`/api/checkpoints/${c1.id}/revoke`).set(a.auth)
    expect((await scan(fresh.token)).body.reason).toBe('REVOKED_QR')
    expect((await scan('https://example.com/pay')).body).toMatchObject({ result: 'wrong', reason: 'UNKNOWN_QR' })
    const alerts = (await request(app).get('/api/alerts').set(a.auth)).body.alerts
    expect(alerts.filter((x: any) => x.kind === 'wrong_qr')).toHaveLength(2)
  })
})

describe('routes + schedule (C3)', () => {
  it('preview: every 60 min 22:00–06:00 = 8 rounds; route creates rounds; bad schedule refused', async () => {
    const { a, site, c1, c2 } = await setup()
    const p = (await request(app).post('/api/routes/preview').set(a.auth).send({ siteId: site.id, date: '2026-12-12', schedule: { ...ALL_DAY, everyMin: 60, times: [], start: '22:00', end: '06:00', randomExtra: 2 } })).body
    expect(p.rounds).toHaveLength(10)
    expect((await request(app).post('/api/routes').set(a.auth).send({ siteId: site.id, name: 'Bad', stops: [{ checkpointId: c1.id }], schedule: { ...ALL_DAY, everyMin: 5, times: [] } })).status).toBe(400)
    const r = await request(app).post('/api/routes').set(a.auth).send({ siteId: site.id, name: 'Night Round A', stops: [{ checkpointId: c1.id }, { checkpointId: c2.id }], schedule: ALL_DAY })
    expect(r.status).toBe(201)
    const rounds = (await request(app).get(`/api/rounds?siteId=${site.id}`).set(a.auth)).body.rounds
    expect(rounds.length).toBeGreaterThan(0)
    expect(rounds[0]).toMatchObject({ routeName: 'Night Round A', total: 2, status: 'scheduled' })
  })
})

describe('scan validation (C4, C5)', () => {
  it('order of checks and the 4 results; fixed order flags a skip; round completes; repeat upload = same answer', async () => {
    const { a, site, c1, c2, c3, x1, scan, onDuty, gh } = await setup()
    await request(app).post('/api/routes').set(a.auth).send({ siteId: site.id, name: 'Night Round A', ordered: true, stops: [{ checkpointId: c1.id }, { checkpointId: c2.id }, { checkpointId: c3.id, mandatory: false }], schedule: ALL_DAY })
    expect((await scan(c1.token)).body.code).toBe('NOT_ON_DUTY')
    await onDuty()
    // 8d other site (QR checked before GPS: even a perfect fix does not help)
    expect((await scan(x1.token)).body).toMatchObject({ result: 'wrong', reason: 'WRONG_SITE_QR', otherSite: 'Green Valley' })
    // 8c weak GPS — not stored unless saved
    expect((await scan(c2.token, { ...AT(0.0005), acc: 85 })).body).toMatchObject({ result: 'weak', needAcc: 30 })
    // 8b too far
    expect((await scan(c2.token, AT(0.002))).body).toMatchObject({ result: 'far', allowedM: 20 })
    const saved = (await scan(c2.token, AT(0.002), { saveForReview: true })).body
    expect(saved).toMatchObject({ result: 'review', scan: { result: 'review', flags: ['GPS_OUT_OF_RANGE'] } })
    // 8a, but out of the fixed order (KT2-02 before KT2-01)
    const s2 = (await scan(c2.token, AT(0.0005))).body
    expect(s2).toMatchObject({ result: 'ok', flags: ['OUT_OF_SEQUENCE'], round: { done: 1, total: 3 } })
    const id = randomUUID()
    const body = { clientId: id, token: c1.token, at: new Date().toISOString(), gps: AT() }
    const s1 = (await request(app).post('/api/mobile/scans').set(gh).send(body)).body
    expect(s1).toMatchObject({ result: 'ok', flags: ['IMPOSSIBLE_TRAVEL'], round: { status: 'completed', done: 2 } }) // 55 m in a split second
    expect((await request(app).post('/api/mobile/scans').set(gh).send(body)).body).toMatchObject({ duplicate: true, result: 'ok' })
    // indoor checkpoint: weak GPS never blocks
    expect((await scan(c3.token, { ...AT(), acc: 90 })).body).toMatchObject({ result: 'ok', flags: ['INDOOR_GPS_SKIPPED'] })
    const patrol = (await request(app).get('/api/mobile/patrol').set(gh)).body
    expect(patrol.onDuty).toBe(true)
    expect(JSON.stringify(patrol)).not.toContain('JGP1.')
    const done = patrol.rounds.find((r: any) => r.status === 'completed')
    expect(done.stops.map((s: any) => s.done)).toEqual([true, true, true])
    const detail = (await request(app).get(`/api/rounds/${done.id}`).set(a.auth)).body
    expect(detail.scans.map((s: any) => s.code)).toEqual(['KT2-02', 'KT2-01', 'KT2-03'])
  })
  it('any-order route: no sequence flag (C5); mock GPS refused', async () => {
    const { a, site, c1, c2, scan, onDuty } = await setup()
    await request(app).post('/api/routes').set(a.auth).send({ siteId: site.id, name: 'Any', ordered: false, stops: [{ checkpointId: c1.id }, { checkpointId: c2.id }], schedule: ALL_DAY })
    await onDuty()
    expect((await scan(c2.token, AT(0.0005))).body).toMatchObject({ result: 'ok', flags: [] })
    expect((await scan(c1.token, { ...AT(), mock: true })).body).toMatchObject({ result: 'mock' })
  })
})

describe('missed / partial (C6)', () => {
  it('after the end: started round → partial, untouched → missed, alerts raised once', async () => {
    const { a, site, c1, c2, scan, onDuty } = await setup()
    await request(app).post('/api/routes').set(a.auth).send({ siteId: site.id, name: 'Night Round A', ordered: false, stops: [{ checkpointId: c1.id }, { checkpointId: c2.id }], schedule: ALL_DAY })
    await onDuty()
    const s = (await scan(c1.token)).body
    const later = new Date(Date.now() + 3 * 86_400_000)
    await closeRounds(later)
    await closeRounds(later)
    const all = (await request(app).get(`/api/rounds?siteId=${site.id}&date=${s.round.shiftDate}`).set(a.auth)).body.rounds
    expect(all.find((r: any) => r.id === s.round.id).status).toBe('partial')
    expect(all.filter((r: any) => r.id !== s.round.id).every((r: any) => r.status === 'missed')).toBe(true)
    const alerts = (await request(app).get('/api/alerts').set(a.auth)).body.alerts
    const partial = alerts.filter((x: any) => x.kind === 'round_partial')
    expect(partial).toHaveLength(1)
    expect(partial[0].text).toContain('KT2-02')
    const missed = alerts.filter((x: any) => x.kind === 'round_missed')
    expect(missed.length).toBeGreaterThanOrEqual(all.length - 1) // yesterday / today / tomorrow rounds
    expect(new Set(missed.map((x: any) => x.roundId)).size).toBe(missed.length) // once per round
    await request(app).post(`/api/alerts/${partial[0].id}/ack`).set(a.auth)
    expect((await request(app).get('/api/alerts').set(a.auth)).body.alerts.some((x: any) => x.id === partial[0].id)).toBe(false)
  })
})
