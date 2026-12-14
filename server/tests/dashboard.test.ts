import { describe, expect, it } from 'vitest'
import request from 'supertest'
import { randomUUID } from 'node:crypto'
import { Types } from 'mongoose'
import { localDate } from '@jgp/shared'
import { runWithTenant } from '../src/db/tenantContext'
import { Attendance } from '../src/models/Attendance'
import { Flag } from '../src/models/Flag'
import { Incident } from '../src/models/Incident'
import { Round } from '../src/models/Round'
import { Sos } from '../src/models/Sos'
import { app, newAgency, nextPhone, useDb } from './helpers'

useDb()
const ago = (min: number) => new Date(Date.now() - min * 60_000)

describe('live dashboard (A1 / C1)', () => {
  it('KPIs and patrols of tonight; client sees own site only and no flags / phones (F1)', async () => {
    const a = await newAgency()
    const site = (await request(app).post('/api/sites').set(a.auth).send({ name: 'Kota Textiles Unit 2', lat: 26.9, lng: 75.8, radiusM: 150 })).body.site
    const other = (await request(app).post('/api/sites').set(a.auth).send({ name: 'Green Valley', lat: 26.95, lng: 75.85, radiusM: 150 })).body.site
    const g = (await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name: 'Suresh Meena', phone: nextPhone(), pin: '4821', siteIds: [site.id] })).body.user
    const gid = new Types.ObjectId(g.id)
    const S = new Types.ObjectId(site.id), O = new Types.ObjectId(other.id)
    const stops = [1, 2].map((n) => ({ checkpointId: new Types.ObjectId(), code: `KT2-0${n}`, name: `Point ${n}`, mandatory: true }))
    const today = localDate(new Date())
    await runWithTenant(a.tenantId, async () => {
      const route = new Types.ObjectId()
      const mk = (siteId: Types.ObjectId, dueMinAgo: number, status: string, verified = 0) => Round.create({ siteId, routeId: route, routeName: 'Night Round A', shiftDate: today, dueAt: ago(dueMinAgo), endsAt: ago(dueMinAgo - 45), stops, verified: stops.slice(0, verified).map((s) => s.checkpointId), status, guardIds: [gid] })
      await mk(S, 300, 'completed', 2)
      await mk(S, 200, 'late', 2)
      await mk(S, 120, 'missed')
      await mk(S, 10, 'in_progress', 1)
      await mk(O, 200, 'missed')
      await Attendance.create({ guardId: gid, guardName: 'Suresh Meena', siteId: S, shiftDate: today, status: 'on_duty', in: { at: ago(400), receivedAt: ago(400), clientEventId: randomUUID(), method: 'face', faceScore: 90 }, phone: { seenAt: ago(60) } })
      await Incident.create({ number: 1, clientId: randomUUID(), siteId: S, guardId: gid, guardName: 'Suresh Meena', category: 'door', severity: 'low', at: ago(30), receivedAt: ago(30), status: 'open' })
      await Sos.create({ clientId: randomUUID(), siteId: O, guardId: gid, guardName: 'Suresh Meena', at: ago(5), receivedAt: ago(5), status: 'open' })
      await Flag.create({ kind: 'scan', refId: 'r1', siteId: S, guardId: gid, guardName: 'Suresh Meena', codes: ['GPS_WEAK'], at: ago(20), status: 'open' })
    })
    const admin = (await request(app).get('/api/dashboard').set(a.auth)).body
    expect(admin.kpi).toMatchObject({ onDuty: 1, guards: 1, roundsDone: 2, roundsEnded: 4, inProgress: 1, missed: 2, flags: 1, incidentsOpen: 1, sosActive: 1, offline: 1 })
    expect(admin.patrols.find((p: any) => p.status === 'in_progress')).toMatchObject({ site: 'Kota Textiles Unit 2', done: 1, total: 2, now: true, guard: 'Suresh Meena' })
    expect(admin.sites.map((s: any) => [s.name, s.compliance])).toEqual([['Green Valley', 0], ['Kota Textiles Unit 2', 67]])

    const email = `client-${randomUUID().slice(0, 6)}@x.test`
    await request(app).post('/api/users').set(a.auth).send({ role: 'client', name: 'Kota Textiles', email, phone: nextPhone(), password: 'Temp-pass-123', siteIds: [site.id] })
    const c = { Authorization: `Bearer ${(await request(app).post('/api/auth/login').send({ login: email, password: 'Temp-pass-123' })).body.accessToken}` }
    const cl = (await request(app).get('/api/dashboard').set(c)).body
    expect(cl.kpi).toMatchObject({ onDuty: 1, guards: null, missed: 1, flags: null, offline: null, sosActive: 0, incidentsOpen: 1 })
    expect(cl.sites.map((s: any) => s.name)).toEqual(['Kota Textiles Unit 2'])
    expect(cl.patrols.every((p: any) => p.site === 'Kota Textiles Unit 2' && p.flags === 0)).toBe(true)
    expect(cl.alerts).toEqual([])
    expect(JSON.stringify(cl)).not.toMatch(/phone|face/i)
  })
})
