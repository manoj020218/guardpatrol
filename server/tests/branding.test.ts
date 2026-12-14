import { describe, expect, it } from 'vitest'
import request from 'supertest'
import { randomUUID } from 'node:crypto'
import { app, newAgency, nextPhone, useDb } from './helpers'

useDb()

// 1×1 PNG
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const pdfBody = (res: any, cb: any) => { const b: Buffer[] = []; res.on('data', (x: Buffer) => b.push(x)); res.on('end', () => cb(null, Buffer.concat(b))) }

describe('branding (F4)', () => {
  it('logo, name, contact line and colour reach the web header (any role) and the report header', async () => {
    const a = await newAgency()
    const site = (await request(app).post('/api/sites').set(a.auth).send({ name: 'Kota Textiles Unit 2', lat: 26.9, lng: 75.8, radiusM: 150 })).body.site
    expect((await request(app).patch('/api/tenant').set(a.auth).send({ branding: { logo: Buffer.from('not an image').toString('base64') } })).status).toBe(400)
    expect((await request(app).patch('/api/tenant').set(a.auth).send({ branding: { color: '#123456' } })).status).toBe(400)
    const ok = await request(app).patch('/api/tenant').set(a.auth).send({ name: 'Shield Force Security Services', branding: { logo: PNG, color: '#0F766E', contactLine: 'Jaipur · 0141-4000000' } })
    expect(ok.status).toBe(200)
    const email = `client-${randomUUID().slice(0, 6)}@x.test`
    await request(app).post('/api/users').set(a.auth).send({ role: 'client', name: 'Kota Textiles', email, phone: nextPhone(), password: 'Temp-pass-123', siteIds: [site.id] })
    const c = { Authorization: `Bearer ${(await request(app).post('/api/auth/login').send({ login: email, password: 'Temp-pass-123' })).body.accessToken}` }
    expect((await request(app).get('/api/brand').set(c)).body.brand).toEqual({ name: 'Shield Force Security Services', contactLine: 'Jaipur · 0141-4000000', color: '#0F766E', logo: PNG })
    expect((await request(app).get('/api/tenant').set(c)).status).toBe(403) // settings stay admin-only
    const rep = (await request(app).get('/api/reports/site_patrol?from=2026-11-01&to=2026-11-30').set(c)).body
    expect(rep.brand).toMatchObject({ agency: 'Shield Force Security Services', color: '#0F766E', logo: PNG })
    const pdf = await request(app).get('/api/reports/site_patrol?from=2026-11-01&to=2026-11-30&format=pdf').set(c).buffer(true).parse(pdfBody)
    const raw = (pdf.body as Buffer).toString('latin1')
    expect(raw).toContain('/Subtype /Image') // logo drawn
    expect(raw).toContain('Shield Force Security Services') // agency in document info
    await request(app).patch('/api/tenant').set(a.auth).send({ branding: { logo: null } })
    expect((await request(app).get('/api/brand').set(c)).body.brand.logo).toBeNull()
  })
})
