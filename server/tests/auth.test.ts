import { describe, expect, it } from 'vitest'
import request from 'supertest'
import { app, newAgency, nextPhone, useDb } from './helpers'

useDb()

describe('auth (spec A7)', () => {
  it('wrong password → 401 LOGIN_FAILED, same message for unknown user', async () => {
    const a = await newAgency()
    const bad = await request(app).post('/api/auth/login').send({ login: a.email, password: 'nope-nope' })
    const unknown = await request(app).post('/api/auth/login').send({ login: 'ghost@x.test', password: 'nope-nope' })
    expect(bad.status).toBe(401); expect(unknown.status).toBe(401)
    expect(bad.body.message).toBe(unknown.body.message)
  })
  it('guard logs in with phone + PIN; PIN does not work for admins', async () => {
    const a = await newAgency()
    const phone = nextPhone()
    expect((await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name: 'Ramesh Kumar', phone, pin: '4821' })).status).toBe(201)
    const g = await request(app).post('/api/auth/login').send({ login: `+91 ${phone}`, pin: '4821', deviceUid: 'test-phone-0001' })
    expect(g.status).toBe(200); expect(g.body.user.role).toBe('guard')
    expect((await request(app).post('/api/auth/login').send({ login: a.email, pin: '1234' })).status).toBe(401)
  })
  it('refresh rotates; reusing an old refresh token kills all sessions', async () => {
    const a = await newAgency()
    const r1 = await request(app).post('/api/auth/refresh').send({ refreshToken: a.refresh })
    expect(r1.status).toBe(200)
    expect(r1.body.refreshToken).not.toBe(a.refresh)
    const reuse = await request(app).post('/api/auth/refresh').send({ refreshToken: a.refresh })
    expect(reuse.status).toBe(401); expect(reuse.body.code).toBe('REFRESH_REUSED')
    expect((await request(app).post('/api/auth/refresh').send({ refreshToken: r1.body.refreshToken })).status).toBe(401)
  })
  it('logout revokes the refresh token', async () => {
    const a = await newAgency()
    expect((await request(app).post('/api/auth/logout').send({ refreshToken: a.refresh })).status).toBe(200)
    expect((await request(app).post('/api/auth/refresh').send({ refreshToken: a.refresh })).status).toBe(401)
  })
  it('change password clears must-change flag; short password refused', async () => {
    const a = await newAgency()
    expect((await request(app).post('/api/auth/password').set(a.auth).send({ current: a.temp, next: 'short' })).status).toBe(400)
    expect((await request(app).post('/api/auth/password').set(a.auth).send({ current: a.temp, next: 'Str0ng-pass-2026' })).status).toBe(200)
    const l = await request(app).post('/api/auth/login').send({ login: a.email, password: 'Str0ng-pass-2026' })
    expect(l.body.user.mustChangePassword).toBe(false)
  })
  it('disabled user cannot use an existing token', async () => {
    const a = await newAgency()
    const phone = nextPhone()
    const g = await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name: 'Suresh', phone, pin: '1111' })
    const gl = await request(app).post('/api/auth/login').send({ login: phone, pin: '1111', deviceUid: 'test-phone-0002' })
    await request(app).patch(`/api/users/${g.body.user.id}`).set(a.auth).send({ status: 'disabled' })
    expect((await request(app).get('/api/auth/me').set({ Authorization: `Bearer ${gl.body.accessToken}` })).status).toBe(401)
  })
  it('no / bad token → 401', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401)
    expect((await request(app).get('/api/auth/me').set({ Authorization: 'Bearer x.y.z' })).status).toBe(401)
  })
})
