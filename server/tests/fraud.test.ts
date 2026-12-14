import { describe, expect, it } from 'vitest'
import request from 'supertest'
import { randomUUID } from 'node:crypto'
import { FACE_DIM } from '@jgp/shared'
import { runWithTenant } from '../src/db/tenantContext'
import { AuditLog } from '../src/models/AuditLog'
import { closeRounds, expireFaceChecks } from '../src/services/patrol.service'
import { app, newAgency, nextPhone, useDb } from './helpers'

useDb()

const face = () => { const v = Array.from({ length: FACE_DIM }, (_, i) => Math.sin(i + 1)); const n = Math.hypot(...v); return v.map((x) => x / n) }
const NOW_HM = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false })
const SCHEDULE = { start: '00:00', end: '00:00', everyMin: null, times: [NOW_HM], graceMin: 10, minMin: 0, maxMin: 45, days: [], randomExtra: 0 }
const GPS = { lat: 26.9, lng: 75.8, acc: 8 }
const MIN = 60_000

async function setup(opts: { faceRate?: number; minMin?: number } = {}) {
  const a = await newAgency()
  await request(app).patch('/api/tenant').set(a.auth).send({ settings: { randomFaceRate: opts.faceRate ?? 0 } })
  const site = (await request(app).post('/api/sites').set(a.auth).send({ name: 'Kota Textiles Unit 2', ...GPS, radiusM: 150, minAccuracyM: 30 })).body.site
  const phone = nextPhone()
  const g = (await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name: 'Ramesh Kumar', phone, pin: '4821', siteIds: [site.id] })).body.user
  const deviceUid = `dev-${randomUUID()}`
  const l = await request(app).post('/api/auth/login').send({ login: phone, pin: '4821', deviceUid, deviceModel: 'Redmi 12' })
  const gh = { Authorization: `Bearer ${l.body.accessToken}`, 'X-Device-Uid': deviceUid }
  await request(app).post('/api/mobile/face/enrol').set(gh).send({ captures: [face()], liveness: 'blink' })
  await request(app).post(`/api/users/${g.id}/face`).set(a.auth).send({ decision: 'approve' })
  const cp = async (code: string, dLat: number) => (await request(app).post('/api/checkpoints').set(a.auth).send({ siteId: site.id, code, name: `Point ${code}`, lat: 26.9 + dLat, lng: 75.8, radiusM: 20 })).body.checkpoint
  const c1 = await cp('KT2-01', 0)
  const c2 = await cp('KT2-02', 0.0001) // 11 m from the guard's test position, inside its 20 m radius
  await request(app).post('/api/routes').set(a.auth).send({ siteId: site.id, name: 'Night Round A', stops: [{ checkpointId: c1.id }, { checkpointId: c2.id }], schedule: { ...SCHEDULE, minMin: opts.minMin ?? 0 } })
  await request(app).post('/api/mobile/duty/checkin').set(gh).send({ clientEventId: randomUUID(), at: new Date().toISOString(), gps: GPS, faceScore: 90 })
  /** A scan as the app sends it: monotonic clock in the body + clock headers. agoMs = how long ago it really happened. */
  const scan = (token: string, o: { agoMs?: number; phoneSkewMs?: number; clientId?: string; gps?: typeof GPS & { mock?: boolean }; saveForReview?: boolean } = {}) => {
    const boot = 5_000_000
    const realAt = Date.now() - (o.agoMs ?? 0)
    return request(app).post('/api/mobile/scans').set({ ...gh, 'X-Client-Time': new Date(Date.now() + (o.phoneSkewMs ?? 0)).toISOString(), 'X-Client-Elapsed': String(boot + 10 * MIN) })
      .send({ clientId: o.clientId ?? randomUUID(), token, at: new Date(realAt + (o.phoneSkewMs ?? 0)).toISOString(), elapsed: boot + 10 * MIN - (o.agoMs ?? 0), gps: o.gps ?? GPS, ...(o.saveForReview ? { saveForReview: true } : {}) })
  }
  const queue = async (status = 'open') => (await request(app).get(`/api/reviews?status=${status}`).set(a.auth)).body.flags as any[]
  const rounds = async () => (await request(app).get(`/api/rounds?siteId=${site.id}`).set(a.auth)).body.rounds as any[]
  return { a, site, g, gh, phone, deviceUid, c1, c2, scan, queue, rounds }
}

describe('offline round end to end (D1, D2)', () => {
  it('scans made offline upload once, count at their real time, and revive a round closed as missed', async () => {
    const { a, c1, c2, scan, rounds } = await setup()
    await closeRounds(new Date(Date.now() + 120 * MIN)) // the job closed the round while the phone was offline
    expect((await rounds())[0].status).toBe('missed')
    const id1 = randomUUID()
    const r1 = await scan(c1.token, { agoMs: 4 * MIN, clientId: id1 })
    expect(r1.body).toMatchObject({ result: 'ok', scan: { offline: true } })
    // D2: the same upload again (internet cut before the answer arrived) → same answer, no second record
    const again = await scan(c1.token, { agoMs: 4 * MIN, clientId: id1 })
    expect(again.body).toMatchObject({ duplicate: true, result: 'ok' })
    await scan(c2.token, { agoMs: 3 * MIN })
    const r = (await rounds())[0]
    expect(r.done).toBe(2)
    expect(['completed', 'late']).toContain(r.status)
    const scans = (await request(app).get(`/api/rounds/${r.id}`).set(a.auth)).body.scans
    expect(scans).toHaveLength(2)
    expect(Math.abs(Date.parse(scans[0].at) - (Date.now() - 4 * MIN))).toBeLessThan(15_000)
    const alert = (await request(app).get('/api/alerts?open=0').set(a.auth)).body.alerts.find((x: any) => x.kind === 'round_missed')
    expect(alert.text).toContain('offline scans arrived later')
  })
})

describe('fraud signals → review queue (D3, D4, D7)', () => {
  it('mock location refused + queued; clock changed 10 min → TIME_CHANGED with server time used', async () => {
    const { c1, c2, scan, queue, rounds } = await setup()
    expect((await scan(c1.token, { gps: { ...GPS, mock: true } })).body.result).toBe('mock')
    const r = await scan(c2.token, { phoneSkewMs: 10 * MIN })
    expect(r.body.result).toBe('ok')
    expect(r.body.flags).toContain('TIME_CHANGED')
    expect(Math.abs(Date.parse(r.body.scan.at) - Date.now())).toBeLessThan(15_000) // server time, not the phone's +10 min
    const q = await queue()
    expect(q.map((f) => f.codes).flat().sort()).toEqual(['MOCK_LOCATION', 'OUT_OF_SEQUENCE', 'TIME_CHANGED']) // fixed-order route, KT2-02 before KT2-01
    expect(q.find((f) => f.codes.includes('MOCK_LOCATION')).evidence.mock).toBe(true)
    expect((await rounds())[0].flags).toContain('TIME_CHANGED')
  })
  it('decision needs a note, is audited, decided once; accept on a saved-for-review scan counts it for the round', async () => {
    const { a, c1, scan, queue, rounds } = await setup()
    const saved = await scan(c1.token, { gps: { lat: 26.9 + 0.001, lng: 75.8, acc: 8 }, saveForReview: true })
    expect(saved.body.result).toBe('review')
    expect((await rounds())[0].done).toBe(0)
    const [f] = await queue()
    expect(f.codes).toEqual(['GPS_OUT_OF_RANGE'])
    expect((await request(app).post(`/api/reviews/${f.id}/decide`).set(a.auth).send({ decision: 'accept', note: '' })).status).toBe(400)
    const ok = await request(app).post(`/api/reviews/${f.id}/decide`).set(a.auth).send({ decision: 'accept', note: 'Label moved 100 m by client, verified on call' })
    expect(ok.body.flag).toMatchObject({ status: 'accepted', note: 'Label moved 100 m by client, verified on call' })
    expect((await request(app).post(`/api/reviews/${f.id}/decide`).set(a.auth).send({ decision: 'reject', note: 'again' })).body.code).toBe('ALREADY_DECIDED')
    expect((await rounds())[0].done).toBe(1)
    expect(await queue()).toHaveLength(0)
    expect((await queue('decided'))[0].decidedByName).toBeTruthy()
    const logs = await runWithTenant(a.tenantId, () => AuditLog.find({ action: 'review.accepted' }).lean())
    expect(logs).toHaveLength(1)
  })
})

describe('new phone (D5)', () => {
  it('NEW_DEVICE request → supervisor cannot approve → admin approves → new phone works, old phone logged out', async () => {
    const { a, site, phone, gh } = await setup()
    const asked = await request(app).post('/api/auth/login').send({ login: phone, pin: '4821', deviceUid: 'new-phone-0001', deviceModel: 'Realme C53' })
    expect(asked.body.code).toBe('DEVICE_PENDING')
    await request(app).post('/api/auth/login').send({ login: phone, pin: '4821', deviceUid: 'new-phone-0001', deviceModel: 'Realme C53' })
    const q = (await request(app).get('/api/reviews').set(a.auth)).body.flags
    expect(q).toHaveLength(1)
    expect(q[0]).toMatchObject({ kind: 'device', codes: ['NEW_DEVICE'], evidence: { deviceModel: 'Realme C53', prevModel: 'Redmi 12' } })
    const email = `sup-${randomUUID().slice(0, 6)}@x.test`
    await request(app).post('/api/users').set(a.auth).send({ role: 'supervisor', name: 'Naresh', email, phone: nextPhone(), password: 'Temp-pass-123', siteIds: [site.id] })
    const sup = { Authorization: `Bearer ${(await request(app).post('/api/auth/login').send({ login: email, password: 'Temp-pass-123' })).body.accessToken}` }
    expect((await request(app).post(`/api/reviews/${q[0].id}/decide`).set(sup).send({ decision: 'accept', note: 'old phone broken' })).body.code).toBe('ADMIN_ONLY')
    expect((await request(app).post(`/api/reviews/${q[0].id}/decide`).set(a.auth).send({ decision: 'accept', note: 'Old phone broken, saw new one' })).status).toBe(200)
    const l = await request(app).post('/api/auth/login').send({ login: phone, pin: '4821', deviceUid: 'new-phone-0001', deviceModel: 'Realme C53' })
    expect(l.status).toBe(200)
    expect((await request(app).get('/api/mobile/bootstrap').set(gh)).body.code).toBe('DEVICE_NOT_ALLOWED')
  })
})

describe('random face check (D6)', () => {
  it('rate 1: asked at a scan of the round; fail → FACE_FAILED; not answered → FACE_CHECK_MISSED', async () => {
    const { gh, c1, c2, scan, queue } = await setup({ faceRate: 1 })
    const ids = [randomUUID(), randomUUID()]
    const s1 = await scan(c1.token, { clientId: ids[0] })
    const s2 = await scan(c2.token, { clientId: ids[1] })
    const asked = [s1.body, s2.body].filter((b) => b.faceCheck)
    expect(asked).toHaveLength(1) // one per round
    const clientId = s1.body.faceCheck ? ids[0]! : ids[1]!
    expect((await request(app).post(`/api/mobile/scans/${clientId}/face`).set(gh).send({ score: 41 })).body.state).toBe('failed')
    expect((await queue())[0]).toMatchObject({ kind: 'face', codes: ['FACE_FAILED'] })
  })
  it('a face check never answered becomes FACE_CHECK_MISSED; rate 0 never asks', async () => {
    const { c1, c2, scan, queue } = await setup({ faceRate: 1 })
    await scan(c1.token); await scan(c2.token)
    await expireFaceChecks(new Date(Date.now() + 11 * MIN))
    expect((await queue())[0].codes).toEqual(['FACE_CHECK_MISSED'])
    const z = await setup({ faceRate: 0 })
    expect([(await z.scan(z.c1.token)).body.faceCheck, (await z.scan(z.c2.token)).body.faceCheck]).toEqual([false, false])
  })
})
