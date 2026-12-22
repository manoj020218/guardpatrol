import { afterEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import { setMailSender, type Mail } from '../src/services/mail.service'
import { app, newAgency, nextPhone, useDb } from './helpers'

useDb()
afterEach(() => setMailSender(null))

const tokenFrom = (m: Mail) => /reset\?t=([\w-]+)/.exec(m.text)![1]!

describe('forgot password', () => {
  it('emails a one-time link; the new password works, the old one and old sessions do not', async () => {
    const a = await newAgency()
    const sent: Mail[] = []
    setMailSender(async (m) => { sent.push(m) })
    expect((await request(app).post('/api/auth/forgot').send({ login: a.email.toUpperCase() })).status).toBe(200)
    await new Promise((r) => setTimeout(r, 50))
    expect(sent).toHaveLength(1)
    expect(sent[0]!.to).toEqual([a.email])
    const token = tokenFrom(sent[0]!)

    expect((await request(app).post('/api/auth/reset').send({ token, next: 'short' })).status).toBe(400)
    const r = await request(app).post('/api/auth/reset').send({ token, next: 'Brand-new-pass-1' })
    expect(r.status).toBe(200); expect(r.body.login).toBe(a.email)

    const ok = await request(app).post('/api/auth/login').send({ login: a.email, password: 'Brand-new-pass-1' })
    expect(ok.status).toBe(200); expect(ok.body.user.mustChangePassword).toBe(false)
    expect((await request(app).post('/api/auth/login').send({ login: a.email, password: a.temp })).status).toBe(401)
    expect((await request(app).post('/api/auth/refresh').send({ refreshToken: a.refresh })).status).toBe(401)

    const again = await request(app).post('/api/auth/reset').send({ token, next: 'Another-pass-22' })
    expect(again.status).toBe(400); expect(again.body.code).toBe('RESET_INVALID')
  })

  it('same answer for unknown accounts and guards; no mail sent', async () => {
    const a = await newAgency()
    const phone = nextPhone()
    await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name: 'Ramesh', phone, pin: '4821' })
    const sent: Mail[] = []
    setMailSender(async (m) => { sent.push(m) })
    const unknown = await request(app).post('/api/auth/forgot').send({ login: 'ghost@x.test' })
    const guard = await request(app).post('/api/auth/forgot').send({ login: phone })
    expect(unknown.status).toBe(200); expect(guard.status).toBe(200)
    expect(unknown.body).toEqual(guard.body)
    await new Promise((r) => setTimeout(r, 50))
    expect(sent).toHaveLength(0)
  })

  it('a made-up or expired token is refused', async () => {
    expect((await request(app).post('/api/auth/reset').send({ token: 'x'.repeat(43), next: 'Brand-new-pass-1' })).body.code).toBe('RESET_INVALID')
  })
})
