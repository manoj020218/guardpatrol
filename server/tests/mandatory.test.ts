import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { randomUUID } from 'node:crypto'
import { Types } from 'mongoose'
import { localDate } from '@jgp/shared'
import { runWithTenant } from '../src/db/tenantContext'
import { Alert } from '../src/models/Alert'
import { Attendance } from '../src/models/Attendance'
import { Flag } from '../src/models/Flag'
import { Incident } from '../src/models/Incident'
import { Sos } from '../src/models/Sos'
import { escalateSos } from '../src/services/sos.service'
import { app, newAgency, nextPhone, useDb } from './helpers'

useDb()

/** Brief §25 items not already covered by the milestone tests (see TEST_STATUS "Mandatory test list"). */

const login = async (email: string) => ({ Authorization: `Bearer ${(await request(app).post('/api/auth/login').send({ login: email, password: 'Temp-pass-123' })).body.accessToken}` })
async function client(a: { auth: Record<string, string> }, siteIds: string[], name: string) {
  const email = `client-${randomUUID().slice(0, 6)}@x.test`
  const u = (await request(app).post('/api/users').set(a.auth).send({ role: 'client', name, email, phone: nextPhone(), password: 'Temp-pass-123', siteIds })).body.user
  return { u, auth: await login(email) }
}
const site = async (a: { auth: Record<string, string> }, name: string) => (await request(app).post('/api/sites').set(a.auth).send({ name, lat: 26.9, lng: 75.8, radiusM: 150 })).body.site
const guard = async (a: { auth: Record<string, string> }, siteId: string, name: string) => (await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name, phone: nextPhone(), pin: '4821', siteIds: [siteId] })).body.user

describe('multiple agencies, clients and guards (§25)', () => {
  it('two clients of one agency each see only their own site; two guards on one site both count', async () => {
    const a = await newAgency()
    const s1 = await site(a, 'Kota Textiles Unit 2')
    const s2 = await site(a, 'Green Valley Society')
    const g1 = await guard(a, s1.id, 'Suresh Meena')
    const g2 = await guard(a, s1.id, 'Ramesh Kumar')
    const g3 = await guard(a, s2.id, 'Mohd. Irfan')
    await runWithTenant(a.tenantId, async () => {
      for (const [g, s] of [[g1, s1], [g2, s1], [g3, s2]] as const) {
        await Attendance.create({ guardId: new Types.ObjectId(g.id), guardName: g.name, siteId: new Types.ObjectId(s.id), shiftDate: localDate(new Date()), status: 'on_duty', in: { at: new Date(), receivedAt: new Date(), clientEventId: randomUUID(), method: 'face', faceScore: 90 } })
      }
      await Incident.create({ number: 1, clientId: randomUUID(), siteId: new Types.ObjectId(s2.id), guardId: new Types.ObjectId(g3.id), guardName: g3.name, category: 'door', severity: 'low', at: new Date(), receivedAt: new Date(), status: 'open' })
    })
    const c1 = await client(a, [s1.id], 'Kota Textiles')
    const c2 = await client(a, [s2.id], 'Green Valley RWA')
    const d1 = (await request(app).get('/api/dashboard').set(c1.auth)).body
    const d2 = (await request(app).get('/api/dashboard').set(c2.auth)).body
    expect([d1.kpi.onDuty, d1.sites.map((s: any) => s.name), d1.kpi.incidentsOpen]).toEqual([2, ['Kota Textiles Unit 2'], 0])
    expect([d2.kpi.onDuty, d2.sites.map((s: any) => s.name), d2.kpi.incidentsOpen]).toEqual([1, ['Green Valley Society'], 1])
    expect((await request(app).get('/api/incidents').set(c1.auth)).body.incidents).toHaveLength(0)
    expect((await request(app).get('/api/incidents').set(c2.auth)).body.incidents).toHaveLength(1)
    expect((await request(app).get(`/api/reports/site_patrol?from=2026-11-01&to=2026-11-30&siteId=${s2.id}`).set(c1.auth)).status).toBe(403)
    expect((await request(app).get('/api/dashboard').set(a.auth)).body.kpi.onDuty).toBe(3)
  })
})

describe('cross-tenant sweep over patrol, incident, SOS, review, alert and report data (§25)', () => {
  it('agency B cannot list, read, change or decide anything of agency A', async () => {
    const A = await newAgency()
    const B = await newAgency()
    const s = await site(A, 'Kota Textiles Unit 2')
    const g = await guard(A, s.id, 'Suresh Meena')
    const cp = (await request(app).post('/api/checkpoints').set(A.auth).send({ siteId: s.id, code: 'KT2-01', name: 'Main Gate', lat: 26.9, lng: 75.8, radiusM: 20 })).body.checkpoint
    const sched = (await request(app).post('/api/report-schedules').set(A.auth).send({ reportKey: 'site_patrol', recipients: ['ops@client.test'], frequency: 'weekly' })).body.schedule
    const ids = await runWithTenant(A.tenantId, async () => {
      const base = { siteId: new Types.ObjectId(s.id), guardId: new Types.ObjectId(g.id), guardName: g.name, at: new Date(), receivedAt: new Date() }
      const inc = await Incident.create({ ...base, number: 1, clientId: randomUUID(), category: 'fire', severity: 'high', status: 'open' })
      const sos = await Sos.create({ ...base, clientId: randomUUID(), status: 'open' })
      const flag = await Flag.create({ kind: 'scan', refId: 'r1', siteId: base.siteId, guardId: base.guardId, guardName: g.name, codes: ['GPS_WEAK'], at: new Date(), status: 'open' })
      const al = await Alert.create({ siteId: base.siteId, kind: 'incident', at: new Date(), text: 'Fire at Kota' })
      return { inc: String(inc._id), sos: String(sos._id), flag: String(flag._id), al: String(al._id) }
    })
    const b = B.auth
    // lists: nothing of A
    for (const path of ['/api/sites', '/api/checkpoints', '/api/rounds', '/api/incidents', '/api/sos', '/api/reviews', '/api/alerts', '/api/report-schedules', '/api/handovers', '/api/users']) {
      const r = await request(app).get(path).set(b)
      expect(JSON.stringify(r.body), path).not.toMatch(new RegExp(`${s.id}|${ids.inc}|${ids.sos}|${ids.flag}|${ids.al}|${cp.id}|${sched.id}|Kota`))
    }
    const d = (await request(app).get('/api/dashboard').set(b)).body
    expect([d.kpi.onDuty, d.kpi.incidentsOpen, d.kpi.sosActive, d.kpi.flags, d.sites.length]).toEqual([0, 0, 0, 0, 0])
    const rep = (await request(app).get('/api/reports/incidents?from=2026-12-01&to=2026-12-31').set(b)).body
    expect(rep.report.rows).toHaveLength(0)
    // reads and writes by id
    const tries: Array<[string, string, unknown?]> = [
      ['get', `/api/incidents/${ids.inc}`], ['patch', `/api/incidents/${ids.inc}`, { severity: 'low' }], ['post', `/api/incidents/${ids.inc}/resolve`, { action: 'x' }],
      ['post', `/api/sos/${ids.sos}/ack`, {}], ['post', `/api/sos/${ids.sos}/resolve`, { note: 'x' }],
      ['post', `/api/reviews/${ids.flag}/decide`, { decision: 'accepted', note: 'ok' }], ['post', `/api/alerts/${ids.al}/ack`, {}],
      ['patch', `/api/checkpoints/${cp.id}`, { name: 'Hacked' }], ['post', `/api/checkpoints/${cp.id}/revoke`, {}],
      ['patch', `/api/sites/${s.id}`, { name: 'Hacked' }], ['patch', `/api/report-schedules/${sched.id}`, { active: false }],
      ['post', `/api/report-schedules/${sched.id}/send`, {}], ['delete', `/api/report-schedules/${sched.id}`],
      ['get', `/api/reports/site_patrol?from=2026-12-01&siteId=${s.id}`], ['post', '/api/report-schedules', { reportKey: 'site_patrol', siteId: s.id, recipients: ['x@y.test'], frequency: 'weekly' }],
    ]
    for (const [m, path, body] of tries) {
      const r = await (request(app) as any)[m](path).set(b).send(body)
      expect([400, 403, 404], `${m} ${path} → ${r.status}`).toContain(r.status)
    }
    // A's data unchanged
    await runWithTenant(A.tenantId, async () => {
      expect((await Incident.findById(ids.inc).lean())!.severity).toBe('high')
      expect((await Sos.findById(ids.sos).lean())!.status).toBe('open')
      expect((await Flag.findById(ids.flag).lean())!.status).toBe('open')
      expect((await Alert.findById(ids.al).lean())!.ackAt).toBeUndefined()
    })
    expect((await request(app).get('/api/checkpoints').set(A.auth)).body.checkpoints[0].name).toBe('Main Gate')
    expect((await request(app).get('/api/report-schedules').set(A.auth)).body.schedules[0].active).toBe(true)
  })
})

describe('SOS delivery failure (§25)', () => {
  let down: http.Server
  beforeAll(async () => {
    down = http.createServer((_req, res) => { res.statusCode = 500; res.end('{"error":"whatsapp not connected"}') })
    await new Promise<void>((r) => down.listen(0, '127.0.0.1', r))
  })
  afterAll(() => { delete process.env.WA_URL; down.close() })

  it('WhatsApp service failing or unreachable: escalation still rings admins, records the failure, never throws, never repeats', async () => {
    const a = await newAgency()
    const s = await site(a, 'Kota Textiles Unit 2')
    const g = await guard(a, s.id, 'Suresh Meena')
    await request(app).post('/api/users').set(a.auth).send({ role: 'supervisor', name: 'Naresh', email: `sup-${randomUUID().slice(0, 6)}@x.test`, phone: nextPhone(), password: 'Temp-pass-123', siteIds: [s.id] })
    const mk = () => runWithTenant(a.tenantId, () => Sos.create({ siteId: new Types.ObjectId(s.id), guardId: new Types.ObjectId(g.id), guardName: g.name, clientId: randomUUID(), at: new Date(), receivedAt: new Date(), status: 'open' }))
    const t = new Date(Date.now() + 125_000)
    const notes = async (id: unknown) => (await runWithTenant(a.tenantId, () => Sos.findById(id).lean()))!.events!.filter((e: any) => e.kind === 'whatsapp').map((e: any) => e.note)

    process.env.WA_URL = `http://127.0.0.1:${(down.address() as AddressInfo).port}` // answers 500
    const s1 = await mk()
    expect(await escalateSos(t)).toBe(1)
    expect(await notes(s1._id)).toEqual(['WhatsApp sent to 0, failed 1 (some people have no mobile number)'])
    expect((await request(app).get('/api/sos/live?wait=0').set(a.auth)).body.alarms).toMatchObject([{ id: String(s1._id), level: 1 }])

    process.env.WA_URL = 'http://127.0.0.1:1' // nothing listening
    await request(app).post(`/api/sos/${s1._id}/ack`).set(a.auth).send({})
    const s2 = await mk()
    expect(await escalateSos(t)).toBe(1)
    expect(await escalateSos(new Date(t.getTime() + 1000))).toBe(0)
    expect(await notes(s2._id)).toEqual(['WhatsApp sent to 0, failed 1 (some people have no mobile number)'])
  })
})
