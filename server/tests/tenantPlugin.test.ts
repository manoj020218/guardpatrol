import { describe, expect, it } from 'vitest'
import { Types } from 'mongoose'
import { useDb } from './helpers'
import { User } from '../src/models/User'
import { runUnscoped, runWithTenant } from '../src/db/tenantContext'

useDb()

const A = new Types.ObjectId().toString()
const B = new Types.ObjectId().toString()
const mk = (tid: string, name: string) => runWithTenant(tid, () => User.create({ role: 'client', name, email: `${name}@x.test` }))

describe('tenant plugin (ARCHITECTURE D2, spec A2)', () => {
  it('query with no tenant context and no tenantId throws', async () => {
    await expect(User.find({})).rejects.toThrow(/Unscoped/)
    await expect(User.countDocuments({})).rejects.toThrow(/Unscoped/)
  })
  it('queries are scoped to the context tenant automatically', async () => {
    await mk(A, 'alice'); await mk(B, 'bob')
    const names = await runWithTenant(A, () => User.find({}).lean())
    expect(names.map((u) => u.name)).toEqual(['alice'])
  })
  it('naming another tenant in the filter throws', async () => {
    await expect(runWithTenant(A, () => User.find({ tenantId: B }))).rejects.toThrow(/Cross-tenant/)
  })
  it('updates and deletes cannot reach another tenant', async () => {
    const bob = await mk(B, 'bob')
    const r = await runWithTenant(A, () => User.updateOne({ _id: bob._id }, { name: 'hacked' }))
    expect(r.matchedCount).toBe(0)
    const d = await runWithTenant(A, () => User.deleteOne({ _id: bob._id }))
    expect(d.deletedCount).toBe(0)
  })
  it('new documents take the context tenant and refuse another', async () => {
    const u = await mk(A, 'carol')
    expect(String(u.tenantId)).toBe(A)
    await expect(runWithTenant(A, () => User.create({ role: 'client', name: 'x', email: 'x@x.test', tenantId: B }))).rejects.toThrow(/another tenant/)
  })
  it('aggregate is scoped', async () => {
    await mk(A, 'a1'); await mk(B, 'b1'); await mk(B, 'b2')
    const r = await runWithTenant(B, () => User.aggregate([{ $count: 'n' }]))
    expect(r[0].n).toBe(2)
  })
  it('runUnscoped is the only way to see all tenants', async () => {
    await mk(A, 'a1'); await mk(B, 'b1')
    expect(await runUnscoped(() => User.countDocuments({}))).toBe(2)
  })
})
