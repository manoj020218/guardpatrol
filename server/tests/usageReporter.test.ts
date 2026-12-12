import { describe, expect, it } from 'vitest'
import request from 'supertest'
import { app, newAgency, nextPhone, useDb } from './helpers'
import { reportUsage } from '../src/services/usageReporter'

useDb()

describe('usage reporter (spec A6)', () => {
  it('posts active guard count per agency with the bridge secret; failures do not throw', async () => {
    const a = await newAgency()
    await newAgency()
    for (let i = 0; i < 3; i++) await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name: `g${i}`, phone: nextPhone(), pin: '1234' })
    const calls: Array<{ url: string; headers: Record<string, string>; body: { tenantId: string; activeGuards: number } }> = []
    let first = true
    const res = await reportUsage(async (url, init) => {
      calls.push({ url, headers: init.headers, body: JSON.parse(init.body) })
      if (first) { first = false; return { ok: false, status: 503 } }
      return { ok: true, status: 200 }
    })
    expect(calls).toHaveLength(2)
    expect(calls[0]!.url).toBe('https://billing.example.test/api/guardpatrol/usage')
    expect(calls[0]!.headers['X-Bridge-Secret']).toBe(process.env.BRIDGE_SECRET)
    expect(calls.find((c) => c.body.tenantId === a.tenantId)!.body.activeGuards).toBe(3)
    expect(res).toEqual({ sent: 1, failed: 1 })
  })
})
