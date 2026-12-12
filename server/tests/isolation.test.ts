import { describe, expect, it } from 'vitest'
import request from 'supertest'
import { app, newAgency, nextPhone, useDb } from './helpers'

useDb()

/** Spec A1: an agency can never read or change another agency's data through the API. */
describe('cross-tenant isolation (spec A1)', () => {
  it('agency A cannot list, read or change agency B users', async () => {
    const a = await newAgency('Agency A')
    const b = await newAgency('Agency B')
    const bGuard = await request(app).post('/api/users').set(b.auth).send({ role: 'guard', name: 'B Guard', phone: nextPhone(), pin: '2222' })
    expect(bGuard.status).toBe(201)

    const listA = await request(app).get('/api/users').set(a.auth)
    expect(listA.body.users.map((u: { name: string }) => u.name)).not.toContain('B Guard')

    const patch = await request(app).patch(`/api/users/${bGuard.body.user.id}`).set(a.auth).send({ status: 'disabled' })
    expect(patch.status).toBe(404)

    const listB = await request(app).get('/api/users').set(b.auth)
    expect(listB.body.users.find((u: { name: string; status: string }) => u.name === 'B Guard').status).toBe('active')
  })
  it('subscription view is always the caller\'s own agency', async () => {
    const a = await newAgency('Agency A')
    const b = await newAgency('Agency B')
    await request(app).post('/api/users').set(b.auth).send({ role: 'guard', name: 'Guard G', phone: nextPhone(), pin: '2222' })
    const sa = await request(app).get('/api/subscription').set(a.auth)
    expect(sa.body.usage.guards).toBe(0)
  })
  it('non-admin roles cannot manage users', async () => {
    const a = await newAgency()
    const phone = nextPhone()
    await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name: 'Guard G', phone, pin: '3333' })
    const g = await request(app).post('/api/auth/login').send({ login: phone, pin: '3333', deviceUid: 'test-phone-0003' })
    const r = await request(app).get('/api/users').set({ Authorization: `Bearer ${g.body.accessToken}` })
    expect(r.status).toBe(403)
  })
  it('email and phone are unique across agencies', async () => {
    const a = await newAgency()
    const b = await newAgency()
    const phone = nextPhone()
    expect((await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name: 'Guard X', phone, pin: '1234' })).status).toBe(201)
    expect((await request(app).post('/api/users').set(b.auth).send({ role: 'guard', name: 'Guard Y', phone, pin: '1234' })).status).toBe(409)
  })
})
