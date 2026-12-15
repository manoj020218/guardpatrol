import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { randomUUID } from 'node:crypto'
import { FACE_DIM } from '@jgp/shared'
import { escalateSos } from '../src/services/sos.service'
import { app, newAgency, nextPhone, useDb } from './helpers'

useDb()

// Stand-in for the billing whatsapp-service: records what would be sent.
const sentWa: Array<{ phone: string; message: string }> = []
let wa: http.Server
beforeAll(async () => {
  wa = http.createServer((req, res) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => { sentWa.push(JSON.parse(b)); res.end('{"success":true}') }) })
  await new Promise<void>((r) => wa.listen(0, '127.0.0.1', r))
  process.env.WA_URL = `http://127.0.0.1:${(wa.address() as AddressInfo).port}`
})
afterAll(() => { delete process.env.WA_URL; wa.close() })

const face = () => { const v = Array.from({ length: FACE_DIM }, (_, i) => Math.sin(i + 1)); const n = Math.hypot(...v); return v.map((x) => x / n) }

async function setup() {
  const a = await newAgency()
  const mk = async (name: string) => (await request(app).post('/api/sites').set(a.auth).send({ name, lat: 26.9, lng: 75.8, radiusM: 150, minAccuracyM: 30 })).body.site
  const site = await mk('Kota Textiles Unit 2')
  const other = await mk('Green Valley')
  const guard = async (siteId: string, name = 'Suresh Meena') => {
    const phone = nextPhone()
    const g = (await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name, phone, pin: '4821', siteIds: [siteId] })).body.user
    const deviceUid = `dev-${randomUUID()}`
    const l = await request(app).post('/api/auth/login').send({ login: phone, pin: '4821', deviceUid })
    return { g, h: { Authorization: `Bearer ${l.body.accessToken}`, 'X-Device-Uid': deviceUid } }
  }
  const staff = async (role: 'client' | 'supervisor', siteIds: string[], name: string) => {
    const email = `${role}-${randomUUID().slice(0, 6)}@x.test`
    const phone = nextPhone()
    await request(app).post('/api/users').set(a.auth).send({ role, name, email, phone, password: 'Temp-pass-123', siteIds })
    const l = await request(app).post('/api/auth/login').send({ login: email, password: 'Temp-pass-123' })
    return { auth: { Authorization: `Bearer ${l.body.accessToken}` }, phone }
  }
  const g1 = await guard(site.id)
  await request(app).post('/api/mobile/face/enrol').set(g1.h).send({ captures: [face()], liveness: 'blink' })
  await request(app).post(`/api/users/${g1.g.id}/face`).set(a.auth).send({ decision: 'approve' })
  await request(app).post('/api/mobile/duty/checkin').set(g1.h).send({ clientEventId: randomUUID(), at: new Date().toISOString(), gps: { lat: 26.9, lng: 75.8, acc: 8 }, faceScore: 90 })
  const sup = await staff('supervisor', [site.id], 'Naresh Choudhary')
  const watch = (await request(app).post('/api/sos/watch').set(sup.auth).send({ deviceUid: 'sup-phone' })).body.token as string
  return { a, site, other, g1, guard, staff, sup, watch }
}
const raise = (h: Record<string, string>, over: Record<string, unknown> = {}) => request(app).post('/api/mobile/sos').set(h).send({ clientId: randomUUID(), at: new Date().toISOString(), ...over })
const wait = (token: string, etag?: string, w = 25) => request(app).get(`/api/sos/wait?wait=${w}${etag ? `&etag=${etag}` : ''}`).set('X-Watch-Token', token)

describe('SOS fast path → supervisor alarm (E1)', () => {
  it('a waiting alarm watcher is woken at once; guard then sees "delivered"', async () => {
    const { g1, watch } = await setup()
    const idle = (await wait(watch)).body
    expect(idle.alarms).toEqual([])
    const t0 = Date.now()
    const pending = wait(watch, idle.etag)
    await new Promise((r) => setTimeout(r, 300))
    const s = (await raise(g1.h)).body.sos
    const woke = (await pending).body
    expect(Date.now() - t0).toBeLessThan(3000)
    expect(woke.alarms).toMatchObject([{ id: s.id, guardName: 'Suresh Meena', siteName: 'Kota Textiles Unit 2', level: 0 }])
    const mine = (await request(app).get(`/api/mobile/sos/${s.id}`).set(g1.h)).body.sos
    expect(mine.deliveredAt).not.toBeNull()
    expect(mine.status).toBe('open')
  })
  it('idempotent; location follows; only the site\'s supervisor rings, not another site, not the admin (yet)', async () => {
    const { a, g1, other, staff, watch, sup } = await setup()
    const body = { clientId: randomUUID(), at: new Date().toISOString() }
    const s1 = (await request(app).post('/api/mobile/sos').set(g1.h).send(body)).body.sos
    expect((await request(app).post('/api/mobile/sos').set(g1.h).send(body)).body.sos.id).toBe(s1.id)
    await request(app).post(`/api/mobile/sos/${s1.id}/location`).set(g1.h).send({ gps: { lat: 26.9001, lng: 75.8001, acc: 7 } })
    expect((await wait(watch)).body.alarms[0]).toMatchObject({ lat: 26.9001, acc: 7 })
    const sup2 = await staff('supervisor', [other.id], 'Other Supervisor')
    expect((await request(app).get('/api/sos/live?wait=0').set(sup2.auth)).body.alarms).toEqual([])
    expect((await request(app).get('/api/sos/live?wait=0').set(a.auth)).body.alarms).toEqual([])
    expect((await request(app).get('/api/sos/live?wait=0').set(sup.auth)).body.alarms).toHaveLength(1)
  })
  it('"I am safe" is shown but keeps ringing; acknowledge stops it everywhere; resolve needs a note', async () => {
    const { a, g1, watch, sup } = await setup()
    const s = (await raise(g1.h)).body.sos
    await request(app).post(`/api/mobile/sos/${s.id}/safe`).set(g1.h)
    const w1 = (await wait(watch)).body
    expect(w1.alarms[0].guardSafe).toBe(true)
    const pending = wait(watch, w1.etag)
    await request(app).post(`/api/sos/${s.id}/ack`).set(sup.auth).send({})
    expect((await pending).body.alarms).toEqual([])
    expect((await request(app).get(`/api/mobile/sos/${s.id}`).set(g1.h)).body.sos).toMatchObject({ status: 'acknowledged', ackByName: 'Naresh Choudhary' })
    expect((await request(app).get('/api/alerts').set(a.auth)).body.alerts.filter((x: any) => x.kind === 'sos')).toHaveLength(0)
    expect((await request(app).post(`/api/sos/${s.id}/resolve`).set(sup.auth).send({ note: '' })).status).toBe(400)
    const done = (await request(app).post(`/api/sos/${s.id}/resolve`).set(sup.auth).send({ note: 'Stray dog pack at rear gate, guard safe' })).body.sos
    expect(done.events.map((e: any) => e.kind)).toEqual(['raised', 'guard_safe', 'delivered', 'acknowledged', 'resolved'])
  })
  it('offline SOS keeps the time it was pressed (E2); stopped watch key is refused', async () => {
    const { g1, watch, sup } = await setup()
    const at = new Date(Date.now() - 10 * 60_000).toISOString()
    expect((await raise(g1.h, { at })).body.sos).toMatchObject({ offline: true, at })
    await request(app).delete('/api/sos/watch').set(sup.auth)
    expect((await wait(watch)).status).toBe(401)
  })
})

describe('escalation (E3)', () => {
  it('2 min → admins ring + WhatsApp to admins and site supervisors; 5 min → client only if enabled; never twice', async () => {
    const { a, site, g1, staff, sup } = await setup()
    const client = await staff('client', [site.id], 'Kota Textiles security head')
    const s = (await raise(g1.h)).body.sos
    sentWa.length = 0
    const t = (sec: number) => new Date(Date.now() + sec * 1000)
    expect(await escalateSos(t(60))).toBe(0)
    expect(await escalateSos(t(125))).toBe(1)
    expect(await escalateSos(t(126))).toBe(0)
    expect(sentWa.map((m) => m.phone)).toContain(`91${sup.phone}`)
    expect(sentWa[0]!.message).toContain('not acknowledged in 2 min')
    expect((await request(app).get('/api/sos/live?wait=0').set(a.auth)).body.alarms).toMatchObject([{ id: s.id, level: 1 }])
    const n = sentWa.length
    expect(await escalateSos(t(400))).toBe(0) // client step off by default
    await request(app).patch('/api/tenant').set(a.auth).send({ settings: { sosToClient: true } })
    expect(await escalateSos(t(400))).toBe(1)
    expect(sentWa.slice(n).map((m) => m.phone)).toEqual([`91${client.phone}`])
    const ev = (await request(app).get('/api/sos').set(a.auth)).body.sos[0].events.map((e: any) => e.kind)
    expect(ev).toEqual(['raised', 'escalated_admin', 'whatsapp', 'delivered', 'escalated_client', 'whatsapp'])
  })
})

describe('duty handover (kit 14)', () => {
  it('outgoing guard hands over to a named guard; the next guard sees the note; staff list it; clients cannot', async () => {
    const { a, site, g1, guard, staff } = await setup()
    const g2 = await guard(site.id, 'Arjun Yadav')
    const prep = (await request(app).get('/api/mobile/handover').set(g1.h)).body
    expect(prep.stats).toMatchObject({ incidents: 0 })
    expect(prep.guards.map((x: any) => x.name)).toEqual(['Arjun Yadav'])
    const h = (await request(app).post('/api/mobile/handover').set(g1.h).send({ clientId: randomUUID(), toId: g2.g.id, notes: 'Rear gate lock weak. Keys: 6.', checklist: ['keysHanded', 'torch'], at: new Date().toISOString() })).body.handover
    expect(h).toMatchObject({ fromName: 'Suresh Meena', toName: 'Arjun Yadav', checklist: ['keysHanded', 'torch'] })
    const incoming = (await request(app).get('/api/mobile/handover').set(g2.h)).body.incoming
    expect(incoming).toMatchObject({ id: h.id, notes: 'Rear gate lock weak. Keys: 6.' })
    expect((await request(app).post(`/api/mobile/handover/${h.id}/seen`).set(g2.h)).body.handover.seenAt).not.toBeNull()
    expect((await request(app).get('/api/handovers').set(a.auth)).body.handovers).toHaveLength(1)
    const client = await staff('client', [site.id], 'Client')
    expect((await request(app).get('/api/handovers').set(client.auth)).status).toBe(403)
    expect((await request(app).post('/api/mobile/handover').set(g1.h).send({ clientId: randomUUID(), toId: '0'.repeat(24), checklist: [], at: new Date().toISOString() })).status).toBe(400)
  })
})

describe('alarm phone offline (closed app / Xiaomi autostart)', () => {
  it('responder whose alarm phone stopped checking in gets WhatsApp at once; a live one does not', async () => {
    const { a, g1, sup } = await setup()
    const { Watcher } = await import('../src/models/Sos')
    const { runUnscoped } = await import('../src/db/tenantContext')
    // Live alarm phone → only the ring, no WhatsApp at raise time.
    sentWa.length = 0
    const s1 = (await raise(g1.h)).body.sos
    await new Promise((ok) => setTimeout(ok, 300))
    expect(sentWa).toHaveLength(0)
    await request(app).post(`/api/sos/${s1.id}/resolve`).set(a.auth).send({ note: 'test' })
    // Phone went quiet 5 min ago (app swiped away and killed).
    await runUnscoped(() => Watcher.updateMany({}, { lastSeenAt: new Date(Date.now() - 300_000) }))
    const s2 = (await raise(g1.h)).body.sos
    await new Promise((ok) => setTimeout(ok, 300))
    expect(sentWa.map((m) => m.phone)).toEqual([`91${sup.phone}`])
    expect(sentWa[0]!.message).toContain('alarm phone is not connected')
    const ev = (await request(app).get('/api/sos').set(a.auth)).body.sos.find((x: any) => x.id === s2.id).events
    expect(ev.some((e: any) => e.kind === 'whatsapp' && /offline/.test(e.note))).toBe(true)
  })
})
