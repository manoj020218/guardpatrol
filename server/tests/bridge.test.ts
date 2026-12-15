import { afterEach, describe, expect, it } from 'vitest'
import { setMailSender, type Mail } from '../src/services/mail.service'
import request from 'supertest'
import { BRIDGE, app, useDb } from './helpers'

useDb()
afterEach(() => setMailSender(null))

const body = { orgName: 'Rajputana Guarding Co.', adminName: 'Bhanwar Singh', adminEmail: 'Ops@Rajputana.test', adminPhone: '+91 94140 00000', billingClientId: 'bc-1' }

describe('billing bridge (spec A3)', () => {
  it('rejects missing or wrong secret', async () => {
    expect((await request(app).post('/api/bridge/provision').send(body)).status).toBe(401)
    expect((await request(app).post('/api/bridge/provision').set({ 'X-Bridge-Secret': 'wrong-secret-wrong-secret-0000' }).send(body)).status).toBe(401)
  })
  it('provisions a 90-day trial with an admin who can log in and must change password', async () => {
    const r = await request(app).post('/api/bridge/provision').set(BRIDGE).send(body)
    expect(r.status).toBe(201)
    expect(r.body.adminEmail).toBe('ops@rajputana.test')
    const days = (new Date(r.body.trialEndsAt).getTime() - Date.now()) / 86_400_000
    expect(days).toBeGreaterThan(89.9); expect(days).toBeLessThan(90.1)
    const l = await request(app).post('/api/auth/login').send({ login: '9414000000', password: r.body.tempPassword })
    expect(l.status).toBe(200)
    expect(l.body.user.mustChangePassword).toBe(true)
    expect(l.body.user.role).toBe('agency_admin')
    const s = await request(app).get('/api/subscription').set({ Authorization: `Bearer ${l.body.accessToken}` })
    expect(s.body.subscription.state).toBe('trial')
    expect(s.body.limits).toMatchObject({ guards: 10, sites: 2 })
  })
  it('duplicate email or billing client → 409, nothing half-created', async () => {
    await request(app).post('/api/bridge/provision').set(BRIDGE).send(body)
    const dupEmail = await request(app).post('/api/bridge/provision').set(BRIDGE).send({ ...body, billingClientId: 'bc-2', adminPhone: undefined })
    expect(dupEmail.status).toBe(409)
    const dupClient = await request(app).post('/api/bridge/provision').set(BRIDGE).send({ ...body, adminEmail: 'other@x.test', adminPhone: undefined })
    expect(dupClient.status).toBe(409)
  })
  it('subscription update from billing changes status, period and limits', async () => {
    await request(app).post('/api/bridge/provision').set(BRIDGE).send(body)
    const r = await request(app).post('/api/bridge/subscription').set(BRIDGE).send({ billingClientId: 'bc-1', status: 'active', plan: 'standard', periodEndsAt: '2028-01-31T00:00:00Z', limits: { guards: 60, sites: 10 } })
    expect(r.status).toBe(200)
    expect(r.body.subscription.status).toBe('active')
    expect(r.body.limits).toMatchObject({ guards: 60, sites: 10, admins: 3 })
    expect((await request(app).post('/api/bridge/subscription').set(BRIDGE).send({ billingClientId: 'nope' })).status).toBe(404)
  })
})

describe('welcome message after signup', () => {
  it('emails the admin the dashboard link, login and temporary password', async () => {
    const sent: Mail[] = []
    setMailSender(async (m) => { sent.push(m) })
    const r = await request(app).post('/api/bridge/provision').set(BRIDGE).send({ ...body, adminEmail: 'welcome@rajputana.test', adminPhone: '+91 94140 00009', billingClientId: 'bc-w' })
    expect(r.status).toBe(201)
    await new Promise((ok) => setTimeout(ok, 50))
    expect(sent).toHaveLength(1)
    expect(sent[0]!.to).toEqual(['welcome@rajputana.test'])
    expect(sent[0]!.text).toContain('Open your Guard Patrol dashboard: ')
    expect(sent[0]!.text).toContain('/login')
    expect(sent[0]!.text).toContain(r.body.tempPassword)
  })
})
