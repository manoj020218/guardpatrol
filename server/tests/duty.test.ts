import { describe, expect, it } from 'vitest'
import request from 'supertest'
import { randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import { FACE_DIM } from '@jgp/shared'
import { app, newAgency, nextPhone, useDb } from './helpers'
import { Tenant } from '../src/models/Tenant'
import { User } from '../src/models/User'
import { runUnscoped } from '../src/db/tenantContext'

useDb()

const SITE = { name: 'Mahindra SEZ Gate 2', lat: 26.9, lng: 75.8, radiusM: 100, minAccuracyM: 30 }
const face = (seed: number) => {
  const v = Array.from({ length: FACE_DIM }, (_, i) => Math.sin(i * seed + 1))
  const n = Math.hypot(...v)
  return v.map((x) => x / n)
}
const AT_SITE = { lat: 26.9003, lng: 75.8, acc: 8 }
const punch = (over: Record<string, unknown> = {}) => ({ clientEventId: randomUUID(), at: new Date().toISOString(), gps: AT_SITE, faceScore: 86, ...over })

/** Agency + one site + one guard logged in on a phone, face approved unless told otherwise. */
async function setup(opts: { approve?: boolean } = {}) {
  const a = await newAgency()
  const site = (await request(app).post('/api/sites').set(a.auth).send(SITE)).body.site
  const phone = nextPhone()
  const g = (await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name: 'Ramesh Kumar', phone, pin: '4821', siteIds: [site.id] })).body.user
  const deviceUid = `dev-${randomUUID()}`
  const l = await request(app).post('/api/auth/login').send({ login: phone, pin: '4821', deviceUid, deviceModel: 'Redmi 12' })
  const gh = { Authorization: `Bearer ${l.body.accessToken}`, 'X-Device-Uid': deviceUid }
  if (opts.approve !== false) {
    await request(app).post('/api/mobile/face/enrol').set(gh).send({ captures: [face(1), face(1.001)], liveness: 'blink', thumbs: ['QUJD'] })
    await request(app).post(`/api/users/${g.id}/face`).set(a.auth).send({ decision: 'approve' })
  }
  return { a, site, g, phone, deviceUid, gh }
}

describe('sites + agency settings', () => {
  it('trial allows 2 sites; supervisor sees only own; guard cannot list', async () => {
    const { a, site, gh } = await setup({ approve: false })
    expect((await request(app).post('/api/sites').set(a.auth).send({ ...SITE, name: 'Site B' })).status).toBe(201)
    const third = await request(app).post('/api/sites').set(a.auth).send({ ...SITE, name: 'Site C' })
    expect(third.status).toBe(403); expect(third.body.code).toBe('PLAN_LIMIT')
    await request(app).post('/api/users').set(a.auth).send({ role: 'supervisor', name: 'Naresh', email: `sup-${randomUUID().slice(0, 6)}@x.test`, password: 'Temp-pass-123', siteIds: [site.id] }).then(async (r) => {
      const l = await request(app).post('/api/auth/login').send({ login: r.body.user.email, password: 'Temp-pass-123' })
      const list = await request(app).get('/api/sites').set({ Authorization: `Bearer ${l.body.accessToken}` })
      expect(list.body.sites.map((s: { id: string }) => s.id)).toEqual([site.id])
    })
    expect((await request(app).get('/api/sites').set(gh)).status).toBe(403)
  })
  it('emergency numbers: admin-entered, max 4 on SOS; site list overrides agency defaults', async () => {
    const { a, site, gh } = await setup()
    const five = Array.from({ length: 5 }, (_, i) => ({ label: `N${i}`, number: `10${i}`, onSos: true }))
    expect((await request(app).patch('/api/tenant').set(a.auth).send({ defaultEmergency: five })).status).toBe(400)
    await request(app).patch('/api/tenant').set(a.auth).send({ defaultEmergency: [{ label: 'Police', number: '100', onSos: true }, { label: 'Office', number: '9414000000', onSos: false }] })
    let b = await request(app).get('/api/mobile/bootstrap').set(gh)
    expect(b.body.sites[0].sos).toEqual([{ label: 'Police', number: '100' }])
    await request(app).patch(`/api/sites/${site.id}`).set(a.auth).send({ emergency: [{ label: 'SEZ control room', number: '0141 2770000', onSos: true }] })
    b = await request(app).get('/api/mobile/bootstrap').set(gh)
    expect(b.body.sites[0].sos).toEqual([{ label: 'SEZ control room', number: '0141 2770000' }])
    expect(b.body.agency.faceThreshold).toBe(60)
  })
})

describe('phone binding (B3)', () => {
  it('first PIN login binds the phone; another phone is refused until an admin allows it', async () => {
    const { a, g, phone, deviceUid, gh } = await setup({ approve: false })
    expect((await request(app).post('/api/auth/login').send({ login: phone, pin: '4821' })).body.code).toBe('DEVICE_REQUIRED')
    expect((await request(app).post('/api/auth/login').send({ login: phone, pin: '4821', deviceUid })).status).toBe(200)
    const other = await request(app).post('/api/auth/login').send({ login: phone, pin: '4821', deviceUid: 'another-phone-1' })
    expect(other.status).toBe(403); expect(other.body.code).toBe('DEVICE_PENDING') // D5: request goes to the admin's review queue
    expect((await request(app).get('/api/mobile/bootstrap').set({ ...gh, 'X-Device-Uid': 'another-phone-1' })).body.code).toBe('DEVICE_NOT_ALLOWED')
    const list = await request(app).get('/api/users?role=guard').set(a.auth)
    expect(list.body.users[0].device.model).toBe('Redmi 12')
    expect((await request(app).post(`/api/users/${g.id}/device/release`).set(a.auth)).status).toBe(200)
    expect((await request(app).post('/api/auth/login').send({ login: phone, pin: '4821', deviceUid: 'another-phone-1' })).status).toBe(200)
    expect((await request(app).get('/api/mobile/bootstrap').set(gh)).body.code).toBe('DEVICE_NOT_ALLOWED')
  })
})

describe('face enrolment (C1)', () => {
  it('pending → admin sees thumbs → approve → phone gets the template; encrypted at rest; thumbs dropped', async () => {
    const { a, g, gh } = await setup({ approve: false })
    expect((await request(app).post('/api/mobile/face/enrol').set(gh).send({ captures: [face(1).slice(0, 10)], liveness: 'blink' })).status).toBe(400)
    expect((await request(app).post('/api/mobile/face/enrol').set(gh).send({ captures: [face(2)], liveness: 'turn', thumbs: ['QUJD', 'REVG'] })).status).toBe(201)
    expect((await request(app).get('/api/mobile/face/template').set(gh)).body.code).toBe('FACE_NOT_APPROVED')
    const list = await request(app).get('/api/users?role=guard').set(a.auth)
    expect(list.body.users[0].face.state).toBe('pending')
    expect(JSON.stringify(list.body)).not.toMatch(/"enc"|thumbs/)
    expect((await request(app).get(`/api/users/${g.id}/face`).set(a.auth)).body.face.thumbs).toEqual(['QUJD', 'REVG'])
    expect((await request(app).post(`/api/users/${g.id}/face`).set(a.auth).send({ decision: 'approve' })).body.face.state).toBe('approved')
    const t = await request(app).get('/api/mobile/face/template').set(gh)
    expect(t.body.embedding).toHaveLength(FACE_DIM)
    t.body.embedding.forEach((x: number, i: number) => expect(x).toBeCloseTo(face(2)[i]!, 5))
    const raw = await mongoose.connection.db!.collection('facetemplates').findOne({})
    expect(raw!.enc.data).toBeTypeOf('string'); expect(raw!.thumbs).toBeUndefined()
    expect(JSON.stringify(raw)).not.toContain(String(face(2)[0]).slice(0, 8))
    expect((await request(app).post(`/api/users/${g.id}/face`).set(a.auth).send({ decision: 'approve' })).body.code).toBe('ALREADY_DECIDED')
    // An approved face can still be sent back: duty is blocked until a new enrolment is approved.
    expect((await request(app).post(`/api/users/${g.id}/face`).set(a.auth).send({ decision: 'redo', reason: 'New photo needed' })).body.face.state).toBe('rejected')
    expect((await request(app).get('/api/mobile/face/template').set(gh)).body.code).toBe('FACE_NOT_APPROVED')
    expect((await request(app).post(`/api/users/${g.id}/face`).set(a.auth).send({ decision: 'redo' })).body.code).toBe('ALREADY_DECIDED')
  })
  it('redo → guard sees the reason and can enrol again', async () => {
    const { a, g, gh } = await setup({ approve: false })
    await request(app).post('/api/mobile/face/enrol').set(gh).send({ captures: [face(3)], liveness: 'blink' })
    await request(app).post(`/api/users/${g.id}/face`).set(a.auth).send({ decision: 'redo', reason: 'Cap on head' })
    expect((await request(app).get('/api/mobile/bootstrap').set(gh)).body.face).toEqual({ state: 'rejected', rejectReason: 'Cap on head' })
    expect((await request(app).post('/api/mobile/face/enrol').set(gh).send({ captures: [face(3)], liveness: 'blink' })).body.face.state).toBe('pending')
  })
})

describe('duty check-in / check-out (C2, C3)', () => {
  it('needs an approved face', async () => {
    const { gh } = await setup({ approve: false })
    expect((await request(app).post('/api/mobile/duty/checkin').set(gh).send(punch())).body.code).toBe('FACE_NOT_APPROVED')
  })
  it('online: rejects mock GPS, weak GPS, outside radius, low face score', async () => {
    const { gh } = await setup()
    const bad = async (over: Record<string, unknown>) => (await request(app).post('/api/mobile/duty/checkin').set(gh).send(punch(over))).body
    expect((await bad({ gps: { ...AT_SITE, mock: true } })).code).toBe('GPS_MOCK')
    expect((await bad({ gps: { ...AT_SITE, acc: 60 } })).code).toBe('GPS_WEAK')
    const far = await bad({ gps: { lat: 26.903, lng: 75.8, acc: 8 } })
    expect(far.code).toBe('OUTSIDE_SITE'); expect(far.details.distanceM).toBe(334)
    expect((await bad({ faceScore: 58 })).code).toBe('FACE_NO_MATCH')
  })
  it('check-in, idempotent replay, no double duty, check-out with worked minutes', async () => {
    const { a, gh, site } = await setup()
    const e = punch({ at: new Date(Date.now() - 60_000).toISOString() })
    const r1 = await request(app).post('/api/mobile/duty/checkin').set(gh).send(e)
    expect(r1.status).toBe(201)
    expect(r1.body.attendance).toMatchObject({ siteId: site.id, status: 'on_duty', in: { method: 'face', faceScore: 86, distanceM: 33, offline: false } })
    const r2 = await request(app).post('/api/mobile/duty/checkin').set(gh).send(e)
    expect(r2.status).toBe(200); expect(r2.body.duplicate).toBe(true)
    expect((await request(app).post('/api/mobile/duty/checkin').set(gh).send(punch())).body.code).toBe('ALREADY_ON_DUTY')
    expect((await request(app).get('/api/mobile/bootstrap').set(gh)).body.duty.status).toBe('on_duty')
    const out = await request(app).post('/api/mobile/duty/checkout').set(gh).send(punch())
    expect(out.status).toBe(200); expect(out.body.attendance.status).toBe('completed'); expect(out.body.attendance.workedMin).toBe(0) // online punches use server time (D4), not the phone's
    expect((await request(app).post('/api/mobile/duty/checkout').set(gh).send(punch())).body.code).toBe('NOT_ON_DUTY')
    const day = await request(app).get('/api/attendance').set(a.auth)
    expect(day.body.duties).toHaveLength(1)
    expect((await request(app).get('/api/mobile/duty/history').set(gh)).body.duties).toHaveLength(1)
  })
  it('offline replay outside the site is kept with a flag, not lost', async () => {
    const { gh } = await setup()
    const r = await request(app).post('/api/mobile/duty/checkin').set(gh).send(punch({ at: new Date(Date.now() - 3 * 3_600_000).toISOString(), gps: { lat: 26.903, lng: 75.8, acc: 8 } }))
    expect(r.status).toBe(201)
    expect(r.body.attendance.in).toMatchObject({ offline: true, flags: ['OUTSIDE_SITE'] })
  })
  it('duty keeps working when the subscription has expired (A5)', async () => {
    const { a, gh } = await setup()
    await Tenant.updateOne({ _id: a.tenantId }, { 'subscription.trialEndsAt': new Date(Date.now() - 30 * 86_400_000) })
    expect((await request(app).post('/api/mobile/duty/checkin').set(gh).send(punch())).status).toBe(201)
    expect((await request(app).post('/api/sites').set(a.auth).send({ ...SITE, name: 'New' })).status).toBe(402)
  })
})

describe('manual check-in by supervisor (C4)', () => {
  it('recorded as manual with name and reason; only for own sites', async () => {
    const { a, g, site } = await setup({ approve: false })
    const mk = async (siteIds: string[]) => {
      const email = `sup-${randomUUID().slice(0, 6)}@x.test`
      await request(app).post('/api/users').set(a.auth).send({ role: 'supervisor', name: 'Naresh Choudhary', email, password: 'Temp-pass-123', siteIds })
      const l = await request(app).post('/api/auth/login').send({ login: email, password: 'Temp-pass-123' })
      return { Authorization: `Bearer ${l.body.accessToken}` }
    }
    const other = await mk([])
    expect((await request(app).post('/api/attendance/manual').set(other).send({ guardId: g.id, kind: 'in', reason: 'injury' })).status).toBe(403)
    const sup = await mk([site.id])
    expect((await request(app).post('/api/attendance/manual').set(sup).send({ guardId: g.id, kind: 'in', reason: 'other' })).body.code).toBe('NOTE_REQUIRED')
    const r = await request(app).post('/api/attendance/manual').set(sup).send({ guardId: g.id, kind: 'in', reason: 'injury', note: 'Bandage on face' })
    expect(r.status).toBe(201)
    expect(r.body.attendance.in).toMatchObject({ method: 'manual', faceScore: null, manualByName: 'Naresh Choudhary', manualReason: 'injury' })
    expect((await request(app).post('/api/attendance/manual').set(sup).send({ guardId: g.id, kind: 'out', reason: 'injury' })).body.attendance.status).toBe('completed')
  })
})

describe('isolation of M2 data (A1)', () => {
  it('another agency cannot read or change sites, faces, phones or duties', async () => {
    const { g, site, gh } = await setup()
    await request(app).post('/api/mobile/duty/checkin').set(gh).send(punch())
    const b = await newAgency()
    expect((await request(app).get('/api/sites').set(b.auth)).body.sites).toEqual([])
    expect((await request(app).patch(`/api/sites/${site.id}`).set(b.auth).send({ name: 'Hacked' })).status).toBe(404)
    expect((await request(app).get(`/api/users/${g.id}/face`).set(b.auth)).status).toBe(404)
    expect((await request(app).post(`/api/users/${g.id}/device/release`).set(b.auth)).status).toBe(404)
    expect((await request(app).get(`/api/attendance?siteId=${site.id}`).set(b.auth)).body.duties).toEqual([])
    expect((await request(app).post('/api/attendance/manual').set(b.auth).send({ guardId: g.id, kind: 'out', reason: 'injury' })).status).toBe(404)
  })
})

describe('M2 web support', () => {
  it('roster lists own-site guards with duty; sites must be the agency\'s own', async () => {
    const { a, g, site, gh } = await setup()
    await request(app).post('/api/mobile/duty/checkin').set(gh).send(punch())
    const r = await request(app).get('/api/attendance/roster').set(a.auth)
    expect(r.body.guards).toHaveLength(1)
    expect(r.body.guards[0]).toMatchObject({ id: g.id, duty: { status: 'on_duty', siteId: site.id } })
    const b = await newAgency()
    const bad = await request(app).post('/api/users').set(b.auth).send({ role: 'guard', name: 'Spy Guard', phone: nextPhone(), pin: '1234', siteIds: [site.id] })
    expect(bad.body.code).toBe('BAD_SITE')
    expect((await request(app).patch('/api/tenant').set(a.auth).send({ branding: { contactLine: 'Jaipur · 0141-4000000' } })).body.tenant.branding.contactLine).toBe('Jaipur · 0141-4000000')
  })
})

describe('Play review account (User.reviewMode)', () => {
  it('only the flagged account: no geofence, face approved at once, any phone; fake GPS still refused', async () => {
    const { phone, g, gh } = await setup({ approve: false })
    const LONDON = { lat: 51.5072, lng: -0.1276, acc: 40 }
    // A normal guard is still held to the site.
    expect((await request(app).post('/api/mobile/duty/checkin').set(gh).send(punch({ gps: LONDON }))).body.code).toBe('FACE_NOT_APPROVED')
    await runUnscoped(() => User.updateOne({ _id: g.id }, { reviewMode: true }))
    const dev2 = `dev-${randomUUID()}`
    const l = await request(app).post('/api/auth/login').send({ login: phone, pin: '4821', deviceUid: dev2, deviceModel: 'Pixel 8' })
    expect(l.status).toBe(200) // second phone allowed without admin
    const rh = { Authorization: `Bearer ${l.body.accessToken}`, 'X-Device-Uid': dev2 }
    const en = await request(app).post('/api/mobile/face/enrol').set(rh).send({ captures: [face(1)], liveness: 'blink' })
    expect(en.body.face.state).toBe('approved')
    const b = await request(app).get('/api/mobile/bootstrap').set(rh)
    expect(b.body.sites[0].radiusM).toBeGreaterThan(10_000_000)
    expect((await request(app).post('/api/mobile/duty/checkin').set(rh).send(punch({ gps: { ...LONDON, mock: true } }))).body.code).toBe('GPS_MOCK')
    expect((await request(app).post('/api/mobile/duty/checkin').set(rh).send(punch({ gps: LONDON }))).status).toBe(201)
  })
  it('a normal guard far away is still refused', async () => {
    const { gh } = await setup()
    const r = await request(app).post('/api/mobile/duty/checkin').set(gh).send(punch({ gps: { lat: 51.5, lng: -0.12, acc: 8 } }))
    expect(r.body.code).toBe('OUTSIDE_SITE')
    expect((await request(app).get('/api/mobile/bootstrap').set(gh)).body.sites[0].radiusM).toBe(100)
  })
})
