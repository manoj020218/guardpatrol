import { describe, expect, it, vi } from 'vitest'
import request from 'supertest'
import { app, newAgency, nextPhone, useDb } from './helpers'

useDb()

describe('setup guide progress (/api/setup)', () => {
  it('counts each step for this agency only; admin only', async () => {
    const a = await newAgency()
    const other = await newAgency()
    const get = async (auth = a.auth) => (await request(app).get('/api/setup').set(auth)).body.counts
    expect(await get()).toMatchObject({ sites: 0, checkpoints: 0, routes: 0, guards: 0, guardsOnSite: 0, facesApproved: 0, duties: 0, scans: 0 })
    const site = (await request(app).post('/api/sites').set(a.auth).send({ name: 'Gate 2', lat: 26.9, lng: 75.8, radiusM: 100, minAccuracyM: 30 })).body.site
    await request(app).post('/api/checkpoints').set(a.auth).send({ siteId: site.id, code: 'G2-01', name: 'Main gate', lat: 26.9, lng: 75.8, radiusM: 20 })
    await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name: 'Ramesh', phone: nextPhone(), pin: '4821', siteIds: [site.id] })
    await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name: 'No site yet', phone: nextPhone(), pin: '4821', siteIds: [] })
    expect(await get()).toMatchObject({ sites: 1, checkpoints: 1, guards: 2, guardsOnSite: 1 })
    expect(await get(other.auth)).toMatchObject({ sites: 0, checkpoints: 0, guards: 0 })
    expect((await request(app).get('/api/setup')).status).toBe(401)
  })
})

describe('subscription page data', () => {
  it('sends startsAt for the time bar and relays billing invoices (admin only)', async () => {
    const a = await newAgency()
    const s = (await request(app).get('/api/subscription').set(a.auth)).body.subscription
    expect(s.state).toBe('trial')
    expect(typeof s.startsAt).toBe('string')
    const inv = [{ number: 'GP-1', month: '2026-11', amountPaise: 250000, status: 'pending', payUrl: 'https://iotsoft.in/pay/x' }]
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, invoices: inv }), { status: 200 }))
    const r = await request(app).get('/api/subscription/billing').set(a.auth)
    expect(r.body).toMatchObject({ linked: true, invoices: inv })
    expect(String(spy.mock.calls[0]![0])).toMatch(/\/api\/guardpatrol\/account$/)
    spy.mockResolvedValueOnce(new Response('{}', { status: 500 }))
    expect((await request(app).get('/api/subscription/billing').set(a.auth)).body).toMatchObject({ unavailable: true, invoices: [] })
    spy.mockRestore()
  })
})

describe('site / shift change notice for the guard phone', () => {
  it('shows the change in bootstrap until the guard taps OK; admin sees seen / not seen', async () => {
    const { randomUUID } = await import('node:crypto')
    const a = await newAgency()
    const mk = async (name: string) => (await request(app).post('/api/sites').set(a.auth).send({ name, lat: 26.9, lng: 75.8, radiusM: 100, minAccuracyM: 30 })).body.site
    const s1 = await mk('Mall Gate'); const s2 = await mk('Hospital Block B')
    const phone = nextPhone()
    const g = (await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name: 'Ramesh', phone, pin: '4821', siteIds: [s1.id] })).body.user
    const deviceUid = `dev-${randomUUID()}`
    const l = await request(app).post('/api/auth/login').send({ login: phone, pin: '4821', deviceUid, deviceModel: 'Redmi 12' })
    const gh = { Authorization: `Bearer ${l.body.accessToken}`, 'X-Device-Uid': deviceUid }
    const boot = async () => (await request(app).get('/api/mobile/bootstrap').set(gh)).body
    expect((await boot()).notice).toBeNull()
    const p = await request(app).patch(`/api/users/${g.id}`).set(a.auth).send({ siteIds: [s2.id] })
    expect(p.body.user.posting).toMatchObject({ seenAt: null })
    const b = await boot()
    expect(b.notice).toMatchObject({ sites: { from: ['Mall Gate'], to: ['Hospital Block B'] }, shift: null })
    expect(b.sites.map((s: { name: string }) => s.name)).toEqual(['Hospital Block B'])
    // Same site again: no new notice.
    await request(app).patch(`/api/users/${g.id}`).set(a.auth).send({ siteIds: [s2.id] })
    expect((await boot()).notice.at).toBe(b.notice.at)
    expect((await request(app).post('/api/mobile/notice/seen').set(gh).send({ at: b.notice.at })).status).toBe(200)
    expect((await boot()).notice).toBeNull()
    const list = (await request(app).get('/api/users?role=guard').set(a.auth)).body.users
    expect(list[0].posting.seenAt).toBeTruthy()
  })
})
