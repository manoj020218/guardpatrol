// CPU cost of one Mongoose round trip on this machine (baseline for the load test).
import mongoose from 'mongoose'
import { AsyncLocalStorage } from 'node:async_hooks'
import { MongoMemoryServer } from 'mongodb-memory-server'
const mongo = await MongoMemoryServer.create({ binary: { version: '7.0.24' }, instance: { storageEngine: 'wiredTiger' } })
await mongoose.connect(mongo.getUri('bench'))
const M = mongoose.model('B', new mongoose.Schema({ a: Number, s: String }))
const docs = await M.insertMany(Array.from({ length: 1000 }, (_, i) => ({ a: i, s: 'x'.repeat(200) })))
const run = async (label: string, n: number, fn: (i: number) => Promise<unknown>) => {
  for (let i = 0; i < 200; i++) await fn(i)
  const c = process.cpuUsage(); const t = performance.now()
  for (let i = 0; i < n; i++) await fn(i)
  const u = process.cpuUsage(c)
  console.log(label.padEnd(34), `${((performance.now() - t) / n).toFixed(2)} ms wall, ${((u.user + u.system) / 1000 / n).toFixed(2)} ms CPU per op`)
}
await run('findById lean', 2000, (i) => M.findById(docs[i % 1000]!._id).lean())
await run('findOne lean', 2000, (i) => M.findOne({ a: i % 1000 }).lean())
await run('create', 1000, (i) => M.create({ a: 5000 + i, s: 'y' }))
await run('raw driver findOne', 2000, (i) => M.collection.findOne({ _id: docs[i % 1000]!._id }))
const als = new AsyncLocalStorage()
await run('findById lean inside ALS', 2000, (i) => als.run({ t: 1 }, () => M.findById(docs[i % 1000]!._id).lean()))
await mongoose.disconnect(); await mongo.stop()
