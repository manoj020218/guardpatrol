import { afterAll, beforeAll, beforeEach } from 'vitest'
import mongoose from 'mongoose'
import request from 'supertest'
import { randomUUID } from 'node:crypto'
import { createApp } from '../src/app'

export const app = createApp()
export const BRIDGE = { 'X-Bridge-Secret': process.env.BRIDGE_SECRET! }

/** Each test file gets its own fresh database. */
export function useDb(): void {
  beforeAll(async () => {
    await mongoose.connect(process.env.MONGO_URI!, { dbName: `t_${randomUUID().slice(0, 8)}` })
    await Promise.all(Object.values(mongoose.models).map((m) => m.init()))
  })
  beforeEach(async () => {
    const db = mongoose.connection.db!
    for (const c of await db.collections()) await c.deleteMany({})
  })
  afterAll(async () => {
    await mongoose.connection.dropDatabase()
    await mongoose.disconnect()
  })
}

let n = 0
/** Provision an agency through the billing bridge and log its admin in. */
export async function newAgency(name = `Agency ${++n}`) {
  const id = ++n
  const email = `admin${id}@agency${id}.test`
  const p = await request(app).post('/api/bridge/provision').set(BRIDGE).send({ orgName: name, adminName: `Admin ${id}`, adminEmail: email, billingClientId: `bc-${id}-${randomUUID().slice(0, 6)}` })
  if (p.status !== 201) throw new Error(`provision ${p.status} ${JSON.stringify(p.body)}`)
  const l = await request(app).post('/api/auth/login').send({ login: email, password: p.body.tempPassword })
  if (l.status !== 200) throw new Error(`login ${l.status}`)
  return { tenantId: p.body.tenantId as string, billingClientId: '', email, token: l.body.accessToken as string, refresh: l.body.refreshToken as string, temp: p.body.tempPassword as string, auth: { Authorization: `Bearer ${l.body.accessToken}` } }
}

let phone = 9000000000
export const nextPhone = () => String(++phone)
