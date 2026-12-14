import { describe, expect, it } from 'vitest'
import request from 'supertest'
import { randomUUID } from 'node:crypto'
import { FACE_DIM } from '@jgp/shared'
import { app, newAgency, nextPhone, useDb } from './helpers'

useDb()

const face = () => { const v = Array.from({ length: FACE_DIM }, (_, i) => Math.sin(i + 1)); const n = Math.hypot(...v); return v.map((x) => x / n) }
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2000, 7)]).toString('base64')
const VOICE = Buffer.alloc(5000, 3).toString('base64')

async function setup() {
  const a = await newAgency()
  const mk = async (name: string) => (await request(app).post('/api/sites').set(a.auth).send({ name, lat: 26.9, lng: 75.8, radiusM: 150, minAccuracyM: 30 })).body.site
  const site = await mk('Kota Textiles Unit 2')
  const other = await mk('Green Valley')
  const guard = async (siteId: string) => {
    const phone = nextPhone()
    const g = (await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name: 'Suresh Meena', phone, pin: '4821', siteIds: [siteId] })).body.user
    const deviceUid = `dev-${randomUUID()}`
    const l = await request(app).post('/api/auth/login').send({ login: phone, pin: '4821', deviceUid })
    return { g, h: { Authorization: `Bearer ${l.body.accessToken}`, 'X-Device-Uid': deviceUid } }
  }
  const login = async (role: 'client' | 'supervisor', siteIds: string[]) => {
    const email = `${role}-${randomUUID().slice(0, 6)}@x.test`
    await request(app).post('/api/users').set(a.auth).send({ role, name: role === 'client' ? 'Kota Textiles security head' : 'Naresh Choudhary', email, password: 'Temp-pass-123', siteIds })
    const l = await request(app).post('/api/auth/login').send({ login: email, password: 'Temp-pass-123' })
    return { Authorization: `Bearer ${l.body.accessToken}` }
  }
  const g1 = await guard(site.id)
  await request(app).post('/api/mobile/face/enrol').set(g1.h).send({ captures: [face()], liveness: 'blink' })
  await request(app).post(`/api/users/${g1.g.id}/face`).set(a.auth).send({ decision: 'approve' })
  await request(app).post('/api/mobile/duty/checkin').set(g1.h).send({ clientEventId: randomUUID(), at: new Date().toISOString(), gps: { lat: 26.9, lng: 75.8, acc: 8 }, faceScore: 90 })
  return { a, site, other, g1, guard, login }
}
const report = (h: Record<string, string>, over: Record<string, unknown> = {}) =>
  request(app).post('/api/mobile/incidents').set(h).send({ clientId: randomUUID(), category: 'door', severity: 'medium', note: 'Rear gate lock found open', at: new Date().toISOString(), gps: { lat: 26.9, lng: 75.8, acc: 9 }, mediaCount: 2, ...over })

describe('guard report (kit 10/11, E6)', () => {
  it('"complete" only when every photo / voice note arrived; repeats are harmless', async () => {
    const { g1, guard, site } = await setup()
    const body = { clientId: randomUUID(), category: 'door', severity: 'medium', at: new Date().toISOString(), mediaCount: 2 }
    const r = (await request(app).post('/api/mobile/incidents').set(g1.h).send(body)).body.incident
    expect(r).toMatchObject({ ref: 'IN-1', status: 'open', complete: false, mediaExpected: 2, siteId: site.id })
    expect((await request(app).post('/api/mobile/incidents').set(g1.h).send(body)).body.incident.ref).toBe('IN-1')
    const p = await request(app).post(`/api/mobile/incidents/${r.id}/media`).set(g1.h).send({ n: 0, kind: 'photo', mime: 'image/jpeg', data: JPEG })
    expect(p.body.incident.complete).toBe(false)
    await request(app).post(`/api/mobile/incidents/${r.id}/media`).set(g1.h).send({ n: 0, kind: 'photo', mime: 'image/jpeg', data: JPEG })
    const v = await request(app).post(`/api/mobile/incidents/${r.id}/media`).set(g1.h).send({ n: 1, kind: 'voice', mime: 'audio/webm', data: VOICE, durationSec: 12 })
    expect(v.body.incident).toMatchObject({ complete: true, media: [{ n: 0, kind: 'photo' }, { n: 1, kind: 'voice', durationSec: 12 }] })
    expect((await request(app).post(`/api/mobile/incidents/${r.id}/media`).set(g1.h).send({ n: 2, kind: 'photo', mime: 'audio/webm', data: VOICE })).body.code).toBe('BAD_MEDIA')
    const big = Buffer.alloc(700_000, 1).toString('base64')
    expect((await request(app).post(`/api/mobile/incidents/${r.id}/media`).set(g1.h).send({ n: 2, kind: 'photo', mime: 'image/jpeg', data: big })).body.code).toBe('MEDIA_TOO_BIG')
    const g2 = await guard(site.id)
    expect((await request(app).post(`/api/mobile/incidents/${r.id}/media`).set(g2.h).send({ n: 2, kind: 'photo', mime: 'image/jpeg', data: JPEG })).status).toBe(404)
    expect((await request(app).get('/api/mobile/incidents').set(g1.h)).body.incidents).toHaveLength(1)
  })
  it('offline report keeps the phone time and says so; high severity raises an alert', async () => {
    const { a, g1 } = await setup()
    const at = new Date(Date.now() - 40 * 60_000).toISOString()
    const r = (await report(g1.h, { at, severity: 'high', category: 'suspicious', mediaCount: 0 })).body.incident
    expect(r).toMatchObject({ offline: true, at, complete: true })
    const alerts = (await request(app).get('/api/alerts').set(a.auth)).body.alerts
    expect(alerts[0]).toMatchObject({ kind: 'incident', incidentId: r.id })
    expect(alerts[0].text).toContain('IN-1 Suspicious activity (high)')
  })
})

describe('lifecycle + history (E5)', () => {
  it('acknowledge → investigate → resolve needs an action → close; closed is final; history keeps who and when', async () => {
    const { a, g1, site } = await setup()
    const r = (await report(g1.h, { severity: 'critical', mediaCount: 1 })).body.incident
    await request(app).post(`/api/mobile/incidents/${r.id}/media`).set(g1.h).send({ n: 0, kind: 'photo', mime: 'image/jpeg', data: JPEG })
    const patch = (body: Record<string, unknown>, auth = a.auth) => request(app).patch(`/api/incidents/${r.id}`).set(auth).send(body)
    expect((await patch({ status: 'acknowledged' })).body.incident.status).toBe('acknowledged')
    expect((await request(app).get('/api/alerts').set(a.auth)).body.alerts.filter((x: any) => x.kind === 'incident')).toHaveLength(0) // ack clears the alert
    await patch({ status: 'investigating', note: 'Lock latch broken, not forced.' })
    expect((await patch({ status: 'resolved' })).body.code).toBe('ACTION_REQUIRED')
    await patch({ status: 'resolved', action: 'Lock replaced with heavy-duty padlock' })
    expect((await patch({ status: 'investigating', note: 'Client says gate open again' })).body.incident.status).toBe('investigating')
    await patch({ status: 'closed' })
    expect((await patch({ status: 'investigating' })).body.code).toBe('BAD_TRANSITION')
    const d = (await request(app).get(`/api/incidents/${r.id}`).set(a.auth)).body.incident
    expect(d.history.map((h: any) => h.status ?? h.kind)).toEqual(['open', 'acknowledged', 'investigating', 'action', 'resolved', 'investigating', 'closed'])
    expect(d.history[2].note).toBe('Lock latch broken, not forced.')
    const img = await request(app).get(`/api/incidents/${r.id}/media/0`).set(a.auth)
    expect(img.headers['content-type']).toBe('image/jpeg')
    void site
  })
  it('client sees only own-site incidents and cannot change them; supervisor of the site can', async () => {
    const { a, g1, site, other, login } = await setup()
    const r = (await report(g1.h, { mediaCount: 0 })).body.incident
    const mine = await login('client', [site.id])
    const notMine = await login('client', [other.id])
    expect((await request(app).get('/api/incidents').set(mine)).body.incidents.map((x: any) => x.id)).toEqual([r.id])
    expect((await request(app).get('/api/incidents').set(notMine)).body.incidents).toHaveLength(0)
    expect((await request(app).get(`/api/incidents/${r.id}`).set(notMine)).status).toBe(403)
    expect((await request(app).get(`/api/incidents/${r.id}/media/0`).set(notMine)).status).toBe(403)
    expect((await request(app).patch(`/api/incidents/${r.id}`).set(mine).send({ status: 'acknowledged' })).status).toBe(403)
    const sup = await login('supervisor', [site.id])
    const res = await request(app).patch(`/api/incidents/${r.id}`).set(sup).send({ status: 'acknowledged', assignedTo: null })
    expect(res.body.incident.history[1]).toMatchObject({ status: 'acknowledged', byName: 'Naresh Choudhary' })
    void a
  })
})
