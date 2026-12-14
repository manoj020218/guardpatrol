import { describe, expect, it } from 'vitest'
import request from 'supertest'
import { randomUUID } from 'node:crypto'
import { Types } from 'mongoose'
import { instantOf } from '@jgp/shared'
import { runWithTenant } from '../src/db/tenantContext'
import { Attendance } from '../src/models/Attendance'
import { Flag } from '../src/models/Flag'
import { Incident } from '../src/models/Incident'
import { Round } from '../src/models/Round'
import { Scan } from '../src/models/Scan'
import { Handover, Sos } from '../src/models/Sos'
import { app, newAgency, nextPhone, useDb } from './helpers'

useDb()

const MONTH = '2026-11'
const D = (day: number) => `${MONTH}-${String(day).padStart(2, '0')}`
const at = (day: number, hm: string) => instantOf(D(day), hm, 'Asia/Kolkata')

/** A seeded month on two sites; numbers below are what each report must show (F2). */
async function seed() {
  const a = await newAgency()
  const site = (await request(app).post('/api/sites').set(a.auth).send({ name: 'Kota Textiles Unit 2', lat: 26.9, lng: 75.8, radiusM: 150 })).body.site
  const other = (await request(app).post('/api/sites').set(a.auth).send({ name: 'Green Valley', lat: 26.95, lng: 75.85, radiusM: 150 })).body.site
  const g = (await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name: 'Suresh Meena', phone: nextPhone(), pin: '4821', siteIds: [site.id] })).body.user
  const gid = new Types.ObjectId(g.id)
  const S = new Types.ObjectId(site.id)
  const O = new Types.ObjectId(other.id)
  const cps = [1, 2, 3].map((n) => ({ checkpointId: new Types.ObjectId(), code: `KT2-0${n}`, name: `Point ${n}`, mandatory: true }))
  await runWithTenant(a.tenantId, async () => {
    const route = new Types.ObjectId()
    // site: 10 rounds — 6 completed, 1 late, 2 partial (1 stop missing each), 1 missed; 1 future scheduled (not counted)
    const statuses = ['completed', 'completed', 'completed', 'completed', 'completed', 'completed', 'late', 'partial', 'partial', 'missed']
    for (const [i, status] of statuses.entries()) {
      const day = i + 1
      const verified = status === 'missed' ? [] : status === 'partial' ? cps.slice(0, 2).map((c) => c.checkpointId) : cps.map((c) => c.checkpointId)
      await Round.create({ siteId: S, routeId: route, routeName: 'Night Round A', shiftDate: D(day), dueAt: at(day, '23:00'), endsAt: at(day, '23:55'), stops: cps, verified, status, guardIds: [gid] })
    }
    await Round.create({ siteId: S, routeId: route, routeName: 'Night Round A', shiftDate: D(30), dueAt: new Date(Date.now() + 86_400_000), endsAt: new Date(Date.now() + 90_000_000), stops: cps, status: 'scheduled' })
    // other site: 2 rounds, 1 missed
    const r2 = new Types.ObjectId()
    await Round.create({ siteId: O, routeId: r2, routeName: 'Gate', shiftDate: D(3), dueAt: at(3, '22:00'), endsAt: at(3, '22:50'), stops: cps.slice(0, 1), verified: [cps[0]!.checkpointId], status: 'completed' })
    await Round.create({ siteId: O, routeId: r2, routeName: 'Gate', shiftDate: D(4), dueAt: at(4, '22:00'), endsAt: at(4, '22:50'), stops: cps.slice(0, 1), status: 'missed' })
    // scans: 20 verified (3 offline), 2 review (far), 1 refused mock — on the site
    for (let i = 0; i < 20; i++) await Scan.create({ clientId: randomUUID(), siteId: S, guardId: gid, guardName: 'Suresh Meena', at: at(1 + (i % 9), '23:10'), result: 'verified', acc: 8, distanceM: 5, offline: i < 3, flags: [] })
    for (let i = 0; i < 2; i++) await Scan.create({ clientId: randomUUID(), siteId: S, guardId: gid, guardName: 'Suresh Meena', at: at(5, '23:20'), result: 'review', reason: 'GPS_OUT_OF_RANGE', flags: ['GPS_OUT_OF_RANGE'], acc: 9, distanceM: 64 })
    await Scan.create({ clientId: randomUUID(), siteId: S, guardId: gid, guardName: 'Suresh Meena', at: at(6, '23:20'), result: 'refused', reason: 'MOCK_LOCATION', flags: ['MOCK_LOCATION'], acc: 3 })
    // attendance: 8 duties on site in the month, one of them on D(2)
    for (let day = 1; day <= 8; day++) await Attendance.create({ guardId: gid, guardName: 'Suresh Meena', siteId: S, shiftDate: D(day), status: 'completed', workedMin: 600, in: { at: at(day, '20:00'), receivedAt: at(day, '20:00'), clientEventId: randomUUID(), method: 'face', faceScore: 90 }, out: { at: at(day, '23:59'), receivedAt: at(day, '23:59'), clientEventId: randomUUID(), method: 'face', faceScore: 90 } })
    // 3 incidents (1 high) site, 1 other; 2 SOS (1 answered in 40 s); 4 flags (1 open); 2 handovers (1 read)
    for (const [n, sev] of ['low', 'high', 'medium'].entries()) await Incident.create({ number: n + 1, clientId: randomUUID(), siteId: S, guardId: gid, guardName: 'Suresh Meena', category: 'door', severity: sev, at: at(n + 2, '01:00'), receivedAt: at(n + 2, '01:00'), status: n === 0 ? 'open' : 'closed' })
    await Incident.create({ number: 9, clientId: randomUUID(), siteId: O, guardId: gid, guardName: 'Suresh Meena', category: 'door', severity: 'low', at: at(3, '01:00'), receivedAt: at(3, '01:00') })
    await Sos.create({ clientId: randomUUID(), siteId: S, guardId: gid, guardName: 'Suresh Meena', at: at(7, '02:00'), receivedAt: at(7, '02:00'), status: 'resolved', ackAt: new Date(at(7, '02:00').getTime() + 40_000), ackByName: 'Naresh', resolvedNote: 'false alarm' })
    await Sos.create({ clientId: randomUUID(), siteId: S, guardId: gid, guardName: 'Suresh Meena', at: at(8, '02:00'), receivedAt: at(8, '02:00'), status: 'open' })
    for (const [i, status] of ['open', 'accepted', 'rejected', 'accepted'].entries()) await Flag.create({ kind: 'scan', refId: `r${i}`, siteId: S, guardId: gid, guardName: 'Suresh Meena', codes: ['GPS_WEAK'], at: at(i + 1, '23:00'), status, ...(status !== 'open' ? { decidedByName: 'Naresh', decidedAt: at(i + 1, '23:30'), note: 'checked' } : {}) })
    await Handover.create({ clientId: randomUUID(), siteId: S, fromId: gid, fromName: 'Suresh Meena', toName: 'Day guard', at: at(2, '08:00'), stats: { roundsDone: 3, roundsTotal: 3, incidents: 0, minutes: 600 }, seenAt: at(2, '08:30') })
    await Handover.create({ clientId: randomUUID(), siteId: S, fromId: gid, fromName: 'Suresh Meena', at: at(3, '08:00') })
  })
  const get = (key: string, q: string, auth = a.auth) => request(app).get(`/api/reports/${key}?${q}`).set(auth)
  return { a, site, other, get }
}

const RANGE = `from=${D(1)}&to=${D(30)}`

describe('reports match the database for a seeded month (F2)', () => {
  it('all 15 reports run; key figures equal the seeded counts', async () => {
    const { a, site, get } = await seed()
    const list = (await request(app).get('/api/reports').set(a.auth)).body.reports
    expect(list).toHaveLength(15)
    const R = async (key: string, q = RANGE) => { const r = await get(key, q); expect(r.status, `${key}: ${JSON.stringify(r.body)}`).toBe(200); return r.body.report as { summary: Array<[string, unknown]>; rows: any[] } }
    const sum = (rep: { summary: Array<[string, unknown]> }, k: string) => rep.summary.find(([x]) => x === k)?.[1]
    const S = `&siteId=${site.id}`

    const sp = await R('site_patrol', RANGE + S)
    expect([sum(sp, 'Rounds scheduled'), sum(sp, 'Completed'), sum(sp, 'Missed'), sum(sp, 'Compliance')]).toEqual([10, 7, 1, '70%'])
    expect(sp.rows.reduce((x, r) => x + r.verified, 0)).toBe(20)
    expect(sp.rows.reduce((x, r) => x + r.exceptions, 0)).toBe(3)
    expect(sp.rows.reduce((x, r) => x + r.offline, 0)).toBe(3)

    const cc = await R('client_compliance')
    expect(cc.rows.map((r) => [r.site, r.rounds, r.missed, r.compliance, r.incidents, r.sos])).toEqual([['Green Valley', 2, 1, '50%', 1, 0], ['Kota Textiles Unit 2', 10, 1, '70%', 3, 2]])
    expect(sum(cc, 'Compliance')).toBe('67%')

    const mp = await R('missed_patrols', RANGE + S)
    expect([sum(mp, 'Missed'), sum(mp, 'Partial')]).toEqual([1, 2])
    expect((await R('missed_checkpoints', RANGE + S)).rows).toHaveLength(2 + 3) // 1 stop × 2 partial + 3 stops × 1 missed

    const cp = await R('checkpoint', RANGE + S)
    expect(cp.rows.map((r) => [r.code, r.expected, r.scanned])).toEqual([['KT2-01', 10, 9], ['KT2-02', 10, 9], ['KT2-03', 10, 7]])

    const gp = await R('guard_patrol')
    expect(gp.rows[0]).toMatchObject({ guard: 'Suresh Meena', verified: 20, review: 2, refused: 1, offline: 3 })
    const gps = await R('gps', RANGE + S)
    expect(gps.rows[0]).toMatchObject({ total: 23, inside: 20, far: 2, mock: 1 })

    const inc = await R('incidents')
    expect([sum(inc, 'Incidents'), sum(inc, 'High / critical'), sum(inc, 'Still open')]).toEqual([4, 1, 2])
    const sos = await R('sos')
    expect([sum(sos, 'SOS'), sum(sos, 'Acknowledged'), sum(sos, 'Average answer')]).toEqual([2, 1, '40 s'])
    const sus = await R('suspicious')
    expect([sum(sus, 'Flags'), sum(sus, 'To review'), sum(sus, 'Accepted'), sum(sus, 'Not valid')]).toEqual([4, 1, 2, 1])
    const ho = await R('handover')
    expect([sum(ho, 'Handovers'), sum(ho, 'Read by next guard')]).toEqual([2, 1])

    expect((await R('daily_attendance', `from=${D(2)}`)).rows).toHaveLength(1)
    const ma = await R('monthly_attendance', `from=${D(1)}`)
    expect(ma.rows.find((r) => r.guard === 'Suresh Meena')).toMatchObject({ present: expect.any(Number) })
    expect(ma.rows.find((r) => r.guard === 'Suresh Meena').present + ma.rows.find((r) => r.guard === 'Suresh Meena').late + ma.rows.find((r) => r.guard === 'Suresh Meena').half).toBeGreaterThanOrEqual(8)
    expect((await R('duty_hours', `from=${D(1)}`)).rows).toHaveLength(1)
    expect((await R('supervisors')).rows.length).toBeGreaterThanOrEqual(1)
  })

  it('PDF, Excel and CSV files; range limit; CSV formula cells neutralised', async () => {
    const { get } = await seed()
    const pdf = await get('site_patrol', `${RANGE}&format=pdf`).buffer(true).parse((res, cb) => { const b: Buffer[] = []; res.on('data', (x: Buffer) => b.push(x)); res.on('end', () => cb(null, Buffer.concat(b))) })
    expect(pdf.headers['content-type']).toBe('application/pdf')
    expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-')
    const xlsx = await get('incidents', `${RANGE}&format=xlsx`).buffer(true).parse((res, cb) => { const b: Buffer[] = []; res.on('data', (x: Buffer) => b.push(x)); res.on('end', () => cb(null, Buffer.concat(b))) })
    expect((xlsx.body as Buffer).subarray(0, 2).toString()).toBe('PK')
    const csv = await get('missed_patrols', `${RANGE}&format=csv`)
    expect(csv.text.split('\r\n')[0]).toBe('\uFEFFDate,Due,Route,Site,Status,Checkpoints')
    expect(csv.headers['content-disposition']).toContain('missed_patrols-2026-11-01_2026-11-30.csv')
    expect((await get('site_patrol', `from=${D(1)}&to=2027-03-01`)).body.code).toBe('RANGE_TOO_LONG')
  })
})

describe('client portal sees only its own sites (F1)', () => {
  it('client: patrol reports of its site only; no attendance / suspicious / supervisor reports; no other site', async () => {
    const { a, site, other, get } = await seed()
    const email = `client-${randomUUID().slice(0, 6)}@x.test`
    await request(app).post('/api/users').set(a.auth).send({ role: 'client', name: 'Kota Textiles', email, phone: nextPhone(), password: 'Temp-pass-123', siteIds: [site.id] })
    const c = { Authorization: `Bearer ${(await request(app).post('/api/auth/login').send({ login: email, password: 'Temp-pass-123' })).body.accessToken}` }
    const keys = (await request(app).get('/api/reports').set(c)).body.reports.map((r: any) => r.key)
    expect(keys).not.toContain('suspicious'); expect(keys).not.toContain('monthly_attendance'); expect(keys).not.toContain('supervisors')
    expect((await get('suspicious', RANGE, c)).status).toBe(404)
    expect((await get('site_patrol', `${RANGE}&siteId=${other.id}`, c)).status).toBe(403)
    const cc = (await get('client_compliance', RANGE, c)).body.report
    expect(cc.rows.map((r: any) => r.site)).toEqual(['Kota Textiles Unit 2'])
    const inc = (await get('incidents', RANGE, c)).body.report
    expect(inc.rows).toHaveLength(3)
    expect(JSON.stringify(inc)).not.toMatch(/\b9\d{9}\b/) // no guard phone numbers
  })
})
