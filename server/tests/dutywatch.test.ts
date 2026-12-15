import { describe, expect, it } from 'vitest'
import request from 'supertest'
import { randomUUID } from 'node:crypto'
import { FACE_DIM } from '@jgp/shared'
import { runWithTenant } from '../src/db/tenantContext'
import { Attendance } from '../src/models/Attendance'
import { checkPhones, noteRing, ringFor } from '../src/services/dutyWatch.service'
import { app, newAgency, nextPhone, useDb } from './helpers'

useDb()

const face = () => { const v = Array.from({ length: FACE_DIM }, (_, i) => Math.sin(i + 1)); const n = Math.hypot(...v); return v.map((x) => x / n) }
const NOW_HM = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false })
const SCHEDULE = { start: '00:00', end: '00:00', everyMin: null, times: [NOW_HM], graceMin: 10, minMin: 0, maxMin: 45, days: [], randomExtra: 0 }
const GPS = { lat: 26.9, lng: 75.8, acc: 8 }
const later = (min: number) => new Date(Date.now() + min * 60_000)

async function setup() {
  const a = await newAgency()
  const site = (await request(app).post('/api/sites').set(a.auth).send({ name: 'Kota Textiles Unit 2', ...GPS, radiusM: 150, minAccuracyM: 30 })).body.site
  const phone = nextPhone()
  const g = (await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name: 'Suresh Meena', phone, pin: '4821', siteIds: [site.id] })).body.user
  const deviceUid = `dev-${randomUUID()}`
  const l = await request(app).post('/api/auth/login').send({ login: phone, pin: '4821', deviceUid })
  const gh = { Authorization: `Bearer ${l.body.accessToken}`, 'X-Device-Uid': deviceUid }
  await request(app).post('/api/mobile/face/enrol').set(gh).send({ captures: [face()], liveness: 'blink' })
  await request(app).post(`/api/users/${g.id}/face`).set(a.auth).send({ decision: 'approve' })
  const cp = async (code: string, dLat: number) => (await request(app).post('/api/checkpoints').set(a.auth).send({ siteId: site.id, code, name: code === 'KT2-01' ? 'Main Gate' : 'DG Set Room', lat: 26.9 + dLat, lng: 75.8, radiusM: 20 })).body.checkpoint
  const c1 = await cp('KT2-01', 0)
  const c2 = await cp('KT2-02', 0.0003)
  await request(app).post('/api/routes').set(a.auth).send({ siteId: site.id, name: 'Night Round A', stops: [{ checkpointId: c1.id }, { checkpointId: c2.id }], schedule: SCHEDULE })
  const duty = (await request(app).post('/api/mobile/duty/checkin').set(gh).send({ clientEventId: randomUUID(), at: new Date().toISOString(), gps: GPS, faceScore: 90 })).body.attendance
  const token = (await request(app).post('/api/mobile/duty/watch').set(gh).send({})).body.token as string
  const wait = (etag?: string, w = 0) => request(app).get(`/api/duty-watch/wait?wait=${w}${etag ? `&etag=${etag}` : ''}`).set('X-Watch-Token', token)
  const att = () => runWithTenant(a.tenantId, () => Attendance.findById(duty.id).lean())
  const ring = async (min: number) => runWithTenant(a.tenantId, async () => ringFor((await Attendance.findById(duty.id).lean())!, later(min)))
  return { a, site, gh, c1, c2, duty, token, wait, att, ring }
}

describe('wake-up alarm on the guard phone', () => {
  it('rings when the round is not started 10 min after due; after a scan only when idle again; "awake" snoozes', async () => {
    const { a, gh, c1, wait, ring, att, duty } = await setup()
    expect((await wait()).body).toMatchObject({ onDuty: true, ring: null })
    expect(await ring(5)).toBeNull()
    expect(await ring(11)).toMatchObject({ reason: 'round_due', next: { code: 'KT2-01', name: 'Main Gate' } })
    await request(app).post('/api/mobile/scans').set(gh).send({ clientId: randomUUID(), token: c1.token, at: new Date().toISOString(), gps: GPS })
    expect(await ring(5)).toBeNull()
    expect(await ring(11)).toMatchObject({ reason: 'idle', next: { code: 'KT2-02' } })
    // evidence for disputes: one alert per ring, not one per poll
    const r = (await ring(11))!
    await runWithTenant(a.tenantId, async () => { const x = (await att())!; await noteRing(x, r, later(11)); await noteRing((await att())!, r, later(11)) })
    expect((await request(app).get('/api/alerts').set(a.auth)).body.alerts.filter((x: any) => x.kind === 'wake')).toHaveLength(1)
    void duty
  })
  it('supervisor "Wake guard" wakes a waiting phone at once; "I\'m awake" stops it', async () => {
    const { a, duty, wait, token } = await setup()
    const idle = (await wait()).body
    const t0 = Date.now()
    const pending = wait(idle.etag, 20)
    await new Promise((r) => setTimeout(r, 300))
    await request(app).post(`/api/attendance/${duty.id}/wake`).set(a.auth)
    const woke = (await pending).body
    expect(Date.now() - t0).toBeLessThan(3000)
    expect(woke.ring).toMatchObject({ reason: 'supervisor' })
    await request(app).post('/api/duty-watch/awake').set('X-Watch-Token', token)
    expect((await wait()).body.ring).toBeNull()
  })
})

describe('phone switched off / unreachable', () => {
  it('silent 10 min → one alert; back online is noted; shutdown alerts at once; check-out stops the watch', async () => {
    const { a, gh, wait, token } = await setup()
    await wait()
    expect(await checkPhones(later(5))).toBe(0)
    expect(await checkPhones(later(11))).toBe(1)
    expect(await checkPhones(later(12))).toBe(0)
    let alerts = (await request(app).get('/api/alerts').set(a.auth)).body.alerts.filter((x: any) => x.kind === 'phone_off')
    expect(alerts[0].text).toContain("Suresh Meena's phone not reachable")
    await wait()
    alerts = (await request(app).get('/api/alerts').set(a.auth)).body.alerts.filter((x: any) => x.kind === 'phone_off')
    expect(alerts[0].text).toContain('back online')
    await request(app).post('/api/duty-watch/shutdown').set('X-Watch-Token', token)
    alerts = (await request(app).get('/api/alerts').set(a.auth)).body.alerts.filter((x: any) => x.kind === 'phone_off')
    expect(alerts.some((x: any) => x.text.includes('switched the phone off'))).toBe(true)
    const roster = (await request(app).get('/api/attendance/roster').set(a.auth)).body.guards[0]
    expect(roster.duty.phone.offAt).not.toBeNull()
    await request(app).post('/api/mobile/duty/checkout').set(gh).send({ clientEventId: randomUUID(), at: new Date().toISOString(), gps: GPS, faceScore: 90 })
    expect((await wait()).body.onDuty).toBe(false)
    expect((await wait()).status).toBe(401)
  })
})

describe('SOS from Volume Up (background service, duty watch key)', () => {
  it('raises the same SOS once per clientId, marked as volume; refused without a key or off duty', async () => {
    const { a, gh, token } = await setup()
    const send = (h: Record<string, string>, clientId = 'vol-1234-abcd') => request(app).post('/api/duty-watch/sos').set(h).send({ clientId })
    expect((await send({})).status).toBe(401)
    const r1 = await send({ 'X-Watch-Token': token })
    expect(r1.status).toBe(201)
    const r2 = await send({ 'X-Watch-Token': token })
    expect(r2.body.sosId).toBe(r1.body.sosId) // retry after a lost answer → same SOS
    const list = (await request(app).get('/api/sos').set(a.auth)).body.sos
    expect(list).toHaveLength(1)
    expect(list[0].events[0].note).toContain('Volume Up')
    await request(app).post('/api/mobile/duty/checkout').set(gh).send({ clientEventId: randomUUID(), at: new Date().toISOString(), gps: GPS, faceScore: 90 })
    const off = await send({ 'X-Watch-Token': token }, 'vol-5678-efgh')
    expect([401, 409]).toContain(off.status)
  })
})
