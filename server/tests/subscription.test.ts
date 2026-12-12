import { describe, expect, it } from 'vitest'
import request from 'supertest'
import { BRIDGE, app, newAgency, nextPhone, useDb } from './helpers'
import { Tenant } from '../src/models/Tenant'

useDb()

const setTrialEnd = (tenantId: string, daysFromNow: number) =>
  Tenant.updateOne({ _id: tenantId }, { 'subscription.trialEndsAt': new Date(Date.now() + daysFromNow * 86_400_000) })

describe('subscription gate (spec A4, A5)', () => {
  it('grace period still allows management', async () => {
    const a = await newAgency()
    await setTrialEnd(a.tenantId, -3)
    const s = await request(app).get('/api/subscription').set(a.auth)
    expect(s.body.subscription.state).toBe('grace')
    expect((await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name: 'Guard G', phone: nextPhone(), pin: '1234' })).status).toBe(201)
  })
  it('expired: adding users → 402 SUBSCRIPTION_EXPIRED; reading and login still work', async () => {
    const a = await newAgency()
    await setTrialEnd(a.tenantId, -20)
    const add = await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name: 'Guard G', phone: nextPhone(), pin: '1234' })
    expect(add.status).toBe(402); expect(add.body.code).toBe('SUBSCRIPTION_EXPIRED')
    expect((await request(app).get('/api/users').set(a.auth)).status).toBe(200)
    expect((await request(app).get('/api/subscription').set(a.auth)).body.subscription.state).toBe('expired')
    expect((await request(app).post('/api/auth/login').send({ login: a.email, password: a.temp })).status).toBe(200)
  })
  it('suspended by billing blocks management; re-activation unblocks', async () => {
    const a = await newAgency()
    const t = await Tenant.findById(a.tenantId).lean()
    await request(app).post('/api/bridge/subscription').set(BRIDGE).send({ billingClientId: t!.billingClientId, status: 'suspended' })
    expect((await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name: 'Guard G', phone: nextPhone(), pin: '1234' })).status).toBe(402)
    await request(app).post('/api/bridge/subscription').set(BRIDGE).send({ billingClientId: t!.billingClientId, status: 'active', periodEndsAt: new Date(Date.now() + 365 * 86_400_000).toISOString() })
    expect((await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name: 'Guard G', phone: nextPhone(), pin: '1234' })).status).toBe(201)
  })
})

describe('plan limits (spec B1, trial = 10 guards)', () => {
  it('11th active guard is refused; disabling one frees a place', async () => {
    const a = await newAgency()
    const ids: string[] = []
    for (let i = 0; i < 10; i++) {
      const r = await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name: `Guard ${i}`, phone: nextPhone(), pin: '1234' })
      expect(r.status).toBe(201); ids.push(r.body.user.id)
    }
    const eleventh = await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name: 'Guard 11', phone: nextPhone(), pin: '1234' })
    expect(eleventh.status).toBe(403); expect(eleventh.body.code).toBe('PLAN_LIMIT')
    await request(app).patch(`/api/users/${ids[0]}`).set(a.auth).send({ status: 'disabled' })
    expect((await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name: 'Guard 11', phone: nextPhone(), pin: '1234' })).status).toBe(201)
    expect((await request(app).patch(`/api/users/${ids[0]}`).set(a.auth).send({ status: 'active' })).status).toBe(403)
  })
})
