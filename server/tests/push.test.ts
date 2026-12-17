import { describe, expect, it, vi } from 'vitest'
import request from 'supertest'
import { generateKeyPairSync, randomUUID } from 'node:crypto'
import { writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { env } from '../src/config/env'
import { app, newAgency, nextPhone, useDb } from './helpers'

useDb()

describe('push to the guard phone on a site change', () => {
  it('stores the phone token and sends one FCM message when the admin moves the guard', async () => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
    const file = join(mkdtempSync(join(tmpdir(), 'fcm-')), 'sa.json')
    writeFileSync(file, JSON.stringify({ project_id: 'demo-proj', client_email: 'x@demo.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }), token_uri: 'https://oauth2.example/token' }))
    env.FCM_SERVICE_ACCOUNT_FILE = file

    const a = await newAgency()
    const mk = async (name: string) => (await request(app).post('/api/sites').set(a.auth).send({ name, lat: 26.9, lng: 75.8, radiusM: 100, minAccuracyM: 30 })).body.site
    const s1 = await mk('Mall Gate'); const s2 = await mk('Hospital Block B')
    const phone = nextPhone()
    const g = (await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name: 'Ramesh', phone, pin: '4821', siteIds: [s1.id] })).body.user
    const deviceUid = `dev-${randomUUID()}`
    const l = await request(app).post('/api/auth/login').send({ login: phone, pin: '4821', deviceUid })
    const gh = { Authorization: `Bearer ${l.body.accessToken}`, 'X-Device-Uid': deviceUid }
    const token = 'fcm-token-' + 'x'.repeat(40)
    expect((await request(app).post('/api/mobile/push-token').set(gh).send({ token })).status).toBe(200)

    const real = globalThis.fetch
    const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const u = String(url)
      if (u.startsWith('https://oauth2.example/')) return new Response(JSON.stringify({ access_token: 'at-1', expires_in: 3600 }), { status: 200 })
      if (u.startsWith('https://fcm.googleapis.com/')) return new Response('{}', { status: 200 })
      return real(url, init)
    })
    await request(app).patch(`/api/users/${g.id}`).set(a.auth).send({ siteIds: [s2.id] })
    await vi.waitFor(() => expect(spy.mock.calls.some((c) => String(c[0]).includes('fcm.googleapis.com'))).toBe(true), { timeout: 5000 })
    const call = spy.mock.calls.find((c) => String(c[0]).includes('fcm.googleapis.com'))!
    expect(String(call[0])).toContain('/projects/demo-proj/messages:send')
    const body = JSON.parse(String((call[1] as RequestInit).body))
    expect(body.message.token).toBe(token)
    expect(body.message.notification).toBeUndefined() // data only: the app plays the sound itself
    expect(body.message.data).toMatchObject({ kind: 'posting' })
    expect(body.message.data.say_hi).toContain('Hospital Block B')
    expect(body.message.data.body_en).toContain('New site: Hospital Block B')
    expect(body.message.android.priority).toBe('HIGH')
    spy.mockRestore()
  })
})
