/**
 * Load test at the design target (spec G4 / brief §26): 100 agencies, 1,000 sites, 10,000 guards.
 * Not a capacity claim — one run on one machine, numbers recorded in load/RESULTS.md.
 *
 *   pnpm --filter server build && npx tsx load/loadtest.ts
 *
 * - MongoDB 7 (mongodb-memory-server) and the production bundle (dist/server.js) run as separate processes.
 * - 50 "active" agencies are set up through the API: 2 sites, 4 checkpoints + 1 route per site, 10 guards
 *   logged in on their own phone id, face approved, on duty. Their 1,000 guards send the real scan requests.
 * - The other 50 agencies (900 sites, 9,000 guards) plus 7 days of rounds / scans for every site are
 *   written straight into the database, so indexes and queries work on design-size collections.
 */
import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { cpus, freemem, totalmem } from 'node:os'
import mongoose from 'mongoose'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { FACE_DIM } from '@jgp/shared'

const { MongoClient, ObjectId } = mongoose.mongo
type ObjectId = InstanceType<typeof ObjectId>
type Db = ReturnType<InstanceType<typeof MongoClient>['db']>

const ACTIVE = Number(process.env.LOAD_ACTIVE ?? 50)
const BACKGROUND = Number(process.env.LOAD_BG ?? 50)
const PROFILE = process.env.LOAD_PROFILE === '1' // API under --cpu-prof → load/prof/
const ONLY_A = process.env.LOAD_ONLY_A === '1'
const BG_SITES = 18 // per background agency → 900
const BG_GUARDS = 190 // per background agency → 9,500 (+ 500 active = 10,000)
const HISTORY_DAYS = 7
const PORT = 3999
const BASE = `http://127.0.0.1:${PORT}/api`
const BRIDGE = 'load-bridge-secret-0123456789abcdef'
const GPS = { lat: 26.9, lng: 75.8, acc: 8 }
const NOW_HM = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false })
const face = (() => { const v = Array.from({ length: FACE_DIM }, (_, i) => Math.sin(i + 1)); const n = Math.hypot(...v); return v.map((x) => x / n) })()

type H = Record<string, string>
async function call(method: string, path: string, body?: unknown, headers: H = {}) {
  const t0 = performance.now()
  const r = await fetch(`${BASE}${path}`, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) })
  const ms = performance.now() - t0
  const json = (await r.json().catch(() => ({}))) as any
  return { status: r.status, ms, body: json }
}
async function must(method: string, path: string, body?: unknown, headers: H = {}) {
  const r = await call(method, path, body, headers)
  if (r.status >= 300) throw new Error(`${method} ${path} → ${r.status} ${JSON.stringify(r.body).slice(0, 200)}`)
  return r.body
}
async function pool<T>(items: T[], n: number, fn: (x: T, i: number) => Promise<void>) {
  let next = 0
  await Promise.all(Array.from({ length: n }, async () => { while (next < items.length) { const i = next++; await fn(items[i]!, i) } }))
}
const pct = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]! : 0 }
const stats = (xs: number[]) => ({ n: xs.length, p50: Math.round(pct(xs, 50)), p95: Math.round(pct(xs, 95)), p99: Math.round(pct(xs, 99)), max: Math.round(Math.max(...xs)) })
let phoneN = 7000000000
/** CPU seconds used so far by a process (Windows: Get-Process; elsewhere /proc). */
function cpuSec(pid: number): number {
  if (process.platform === 'win32') return Number(execFileSync('powershell', ['-NoProfile', '-Command', `(Get-Process -Id ${pid}).TotalProcessorTime.TotalSeconds`]).toString().trim())
  const f = execFileSync('cat', [`/proc/${pid}/stat`]).toString().split(' ')
  return (Number(f[13]) + Number(f[14])) / 100
}

type Guard = { h: H; site: number; tokens: string[] }
type Agency = { auth: H; guards: Guard[]; siteIds: string[] }

async function setupActive(i: number): Promise<Agency> {
  const email = `admin${i}@load${i}.test`
  const p = await must('POST', '/bridge/provision', { orgName: `Load Agency ${i}`, adminName: `Admin ${i}`, adminEmail: email, billingClientId: `load-${i}` }, { 'X-Bridge-Secret': BRIDGE })
  const auth = { Authorization: `Bearer ${(await must('POST', '/auth/login', { login: email, password: p.tempPassword })).accessToken}` }
  await must('PATCH', '/tenant', { settings: { randomFaceRate: 0 } }, auth)
  const guards: Guard[] = []
  const siteIds: string[] = []
  for (let s = 0; s < 2; s++) {
    const site = (await must('POST', '/sites', { name: `Load ${i} Site ${s + 1}`, ...GPS, radiusM: 150, minAccuracyM: 30 }, auth)).site
    siteIds.push(site.id)
    const cps = []
    for (let c = 0; c < 4; c++) cps.push((await must('POST', '/checkpoints', { siteId: site.id, code: `L${i}S${s}C${c}`, name: `Point ${c + 1}`, lat: 26.9 + c * 0.00003, lng: 75.8, radiusM: 20 }, auth)).checkpoint)
    await must('POST', '/routes', { siteId: site.id, name: 'Night Round A', stops: cps.map((c: any) => ({ checkpointId: c.id })), schedule: { start: '00:00', end: '00:00', everyMin: null, times: [NOW_HM], graceMin: 10, minMin: 0, maxMin: 45, days: [], randomExtra: 0 } }, auth)
    for (let g = 0; g < 5; g++) {
      const phone = String(++phoneN)
      const u = (await must('POST', '/users', { role: 'guard', name: `Guard ${i}-${s}-${g}`, phone, pin: '4821', siteIds: [site.id] }, auth)).user
      const deviceUid = `load-${randomUUID()}`
      const l = await must('POST', '/auth/login', { login: phone, pin: '4821', deviceUid, deviceModel: 'Load phone' })
      const h = { Authorization: `Bearer ${l.accessToken}`, 'X-Device-Uid': deviceUid }
      await must('POST', '/mobile/face/enrol', { captures: [face], liveness: 'blink' }, h)
      await must('POST', `/users/${u.id}/face`, { decision: 'approve' }, auth)
      await must('POST', '/mobile/duty/checkin', { clientEventId: randomUUID(), at: new Date().toISOString(), gps: GPS, faceScore: 90 }, h)
      guards.push({ h, site: s, tokens: cps.map((c: any) => c.token) })
    }
  }
  return { auth, guards, siteIds }
}

async function seedBackground(db: Db) {
  const now = Date.now()
  let rounds = 0
  let scans = 0
  const allSites: Array<{ tenantId: ObjectId; siteId: ObjectId }> = []
  for (let a = 0; a < BACKGROUND; a++) {
    const tenantId = new ObjectId()
    await db.collection('tenants').insertOne({ _id: tenantId, name: `Background Agency ${a}`, status: 'active', settings: { faceThreshold: 60, randomFaceRate: 0.1, backupChannel: 'none' }, createdAt: new Date() })
    const sites = Array.from({ length: BG_SITES }, (_, s) => ({ _id: new ObjectId(), tenantId, name: `BG ${a} Site ${s}`, lat: 26.9 + s * 0.01, lng: 75.8, radiusM: 150, status: 'active', createdAt: new Date() }))
    await db.collection('sites').insertMany(sites)
    await db.collection('users').insertMany(Array.from({ length: BG_GUARDS }, (_, g) => ({ tenantId, role: 'guard', name: `BG Guard ${a}-${g}`, phone: String(++phoneN), status: 'active', siteIds: [sites[g % BG_SITES]!._id], createdAt: new Date() })))
    for (const s of sites) allSites.push({ tenantId, siteId: s._id })
  }
  // 7 days of history for EVERY site (background + active): 8 rounds a night, 4 scans each
  const active = await db.collection('sites').find({ tenantId: { $nin: allSites.map((x) => x.tenantId) } }, { projection: { tenantId: 1 } }).toArray()
  for (const s of active) allSites.push({ tenantId: s.tenantId, siteId: s._id })
  const guardId = new ObjectId()
  for (const s of allSites) {
    const rs: any[] = []
    const sc: any[] = []
    for (let d = 1; d <= HISTORY_DAYS; d++) for (let k = 0; k < 8; k++) {
      const due = new Date(now - d * 86_400_000 + k * 3_600_000)
      const status = k === 7 && d % 3 === 0 ? 'missed' : 'completed'
      const stops = [0, 1, 2, 3].map((c) => ({ checkpointId: new ObjectId(), code: `C${c}`, name: `Point ${c}`, mandatory: true }))
      rs.push({ tenantId: s.tenantId, siteId: s.siteId, routeId: s.siteId, routeName: 'History', shiftDate: due.toISOString().slice(0, 10), dueAt: due, endsAt: new Date(due.getTime() + 45 * 60_000), stops, verified: status === 'missed' ? [] : stops.map((x) => x.checkpointId), status, guardIds: [guardId], flags: [] })
      if (status !== 'missed') for (const st of stops) sc.push({ tenantId: s.tenantId, clientId: randomUUID(), siteId: s.siteId, guardId, guardName: 'History guard', checkpointId: st.checkpointId, at: new Date(due.getTime() + 5 * 60_000), receivedAt: new Date(due.getTime() + 5 * 60_000), result: 'verified', acc: 8, distanceM: 4, offline: false, flags: [] })
    }
    await db.collection('rounds').insertMany(rs)
    await db.collection('scans').insertMany(sc)
    rounds += rs.length
    scans += sc.length
  }
  return { sites: allSites.length, rounds, scans }
}

async function main() {
  const t0 = Date.now()
  const lines: string[] = []
  const log = (s: string) => { console.log(s); lines.push(s) }
  log(`# Load test — ${new Date().toISOString().slice(0, 16)} (Asia/Kolkata round time ${NOW_HM})`)
  log(`Machine: ${cpus().length} × ${cpus()[0]?.model.trim()}, ${Math.round(totalmem() / 2 ** 30)} GB RAM (${Math.round(freemem() / 2 ** 30)} GB free at start). MongoDB 7 + API + load generator all on this one PC.`)
  const mongo = await MongoMemoryServer.create({ binary: { version: '7.0.24' }, instance: { launchTimeout: 90_000, storageEngine: 'wiredTiger' } })
  const uri = mongo.getUri('guardpatrol')
  let api: ChildProcess | null = null
  try {
    api = spawn(process.execPath, [PROFILE ? 'load/profiled-server.mjs' : 'dist/server.js'], {
      env: { ...process.env, NODE_ENV: 'test', LOG_LEVEL: 'warn', PORT: String(PORT), HOST: '127.0.0.1', MONGO_URI: uri, JWT_SECRET: 'load-jwt-secret-0123456789-abcdefghijklmnop', BRIDGE_SECRET: BRIDGE, FACE_KEY: Buffer.alloc(32, 9).toString('base64'), USAGE_REPORT_HOURS: '0', WA_URL: '', SMTP_URL: '' },
      stdio: [PROFILE ? 'pipe' : 'ignore', 'ignore', 'inherit'],
    })
    for (let i = 0; i < 60; i++) { try { if ((await fetch(`${BASE}/health`)).ok) break } catch { /* starting */ } await new Promise((r) => setTimeout(r, 500)) }

    // ── seed ──
    let ts = Date.now()
    const agencies: Agency[] = []
    await pool(Array.from({ length: ACTIVE }, (_, i) => i), 5, async (i) => { agencies.push(await setupActive(i)) })
    log(`\nSeed: ${ACTIVE} active agencies through the API (${ACTIVE * 2} sites, ${ACTIVE * 8} checkpoints, ${ACTIVE * 10} guards on duty) in ${Math.round((Date.now() - ts) / 1000)} s`)
    ts = Date.now()
    const client = await MongoClient.connect(uri)
    const db = client.db()
    const bg = BACKGROUND ? await seedBackground(db) : { sites: 0 }
    const totals = { tenants: await db.collection('tenants').countDocuments(), sites: await db.collection('sites').countDocuments(), guards: await db.collection('users').countDocuments({ role: 'guard' }), rounds: await db.collection('rounds').countDocuments(), scans: await db.collection('scans').countDocuments() }
    log(`Seed: background data written in ${Math.round((Date.now() - ts) / 1000)} s → totals ${totals.tenants} agencies, ${totals.sites} sites, ${totals.guards} guards, ${totals.rounds} rounds, ${totals.scans} scans (${HISTORY_DAYS} days history for all ${bg.sites} sites)`)
    const guards = agencies.flatMap((a) => a.guards)

    // ── phase A: steady patrol + dashboards ──
    const scanBody = (g: Guard, c: number) => ({ clientId: randomUUID(), token: g.tokens[c]!, at: new Date().toISOString(), gps: GPS })
    const results: Record<string, { ms: number[]; codes: Record<string, number> }> = {}
    const rec = (k: string, r: { status: number; ms: number; body: any }) => {
      results[k] ??= { ms: [], codes: {} }
      results[k].ms.push(r.ms)
      const code = r.status >= 400 ? `HTTP ${r.status}` : r.body?.result ?? String(r.status)
      results[k].codes[code] = (results[k].codes[code] ?? 0) + 1
    }
    const mongoPid = (mongo.instanceInfo as any)?.instance?.mongodProcess?.pid as number | undefined
    const runPhase = async (name: string, conc: number, fn: () => Promise<void>) => {
      const c0 = { api: cpuSec(api!.pid!), db: mongoPid ? cpuSec(mongoPid) : 0, gen: process.cpuUsage() }
      const op0 = (await db.admin().serverStatus()).opcounters as Record<string, number>
      const t = Date.now(); await fn(); const sec = (Date.now() - t) / 1000
      const gen = process.cpuUsage(c0.gen)
      const cpu = { api: cpuSec(api!.pid!) - c0.api, db: mongoPid ? cpuSec(mongoPid) - c0.db : 0, gen: (gen.user + gen.system) / 1e6 }
      const op1 = (await db.admin().serverStatus()).opcounters as Record<string, number>
      const ops = Object.fromEntries(Object.keys(op1).map((k) => [k, Number(((op1[k]! - op0[k]!) / results[name]!.ms.length).toFixed(1))]).filter(([, v]) => Number(v) > 0))
      const s = results[name]!
      log(`Database operations per request: ${JSON.stringify(ops)}`)
      log(`CPU during phase: API ${(cpu.api / sec * 100).toFixed(0)}% of one core (${(cpu.api / s.ms.length * 1000).toFixed(1)} ms per request), MongoDB ${(cpu.db / sec * 100).toFixed(0)}%, load generator ${(cpu.gen / sec * 100).toFixed(0)}% — machine has ${cpus().length} logical cores`)
      log(`\n## ${name} (concurrency ${conc})\n${s.ms.length} requests in ${sec.toFixed(1)} s = **${Math.round(s.ms.length / sec)} req/s**; latency ms ${JSON.stringify(stats(s.ms))}; results ${JSON.stringify(s.codes)}`)
    }
    let dashOn = true
    const dashboards = (async () => {
      while (dashOn && process.env.LOAD_NO_DASH !== '1') await pool(agencies.slice(0, 50), 50, async (a) => { rec('dashboard (50 admins, every ~1 s, during scans)', await call('GET', '/dashboard', undefined, a.auth)); await new Promise((r) => setTimeout(r, 1000)) })
    })()
    if (PROFILE) api.stdin!.write('start' + String.fromCharCode(10))
    if (PROFILE) await db.command({ profile: 2 })
    const A = `A. patrol scans: ${guards.length} guards × 4 checkpoints`
    const CONC = Number(process.env.LOAD_CONC ?? 100)
    await runPhase(A, CONC, () => pool(guards, CONC, async (g) => { for (let c = 0; c < 4; c++) rec(A, await call('POST', '/mobile/scans', scanBody(g, c), g.h)) }))
    dashOn = false
    await dashboards
    if (PROFILE) {
      await db.command({ profile: 0 })
      const rows = await db.collection('system.profile').aggregate([
        { $group: { _id: { ns: '$ns', op: '$op', plan: '$planSummary', cmd: { $ifNull: [{ $first: { $objectToArray: { $ifNull: ['$command.filter', { $ifNull: ['$command.q', {}] }] } } }, null] } }, n: { $sum: 1 }, avg: { $avg: '$millis' }, max: { $max: '$millis' }, total: { $sum: '$millis' }, lock: { $avg: '$locks.Global.timeAcquiringMicros.w' } } },
        { $sort: { total: -1 } }, { $limit: 25 },
      ]).toArray()
      for (const r of rows) console.log(String(Math.round(r.total)).padStart(7), 'ms total', String(r.n).padStart(5), 'x avg', r.avg.toFixed(1).padStart(6), 'max', String(r.max).padStart(5), r._id.ns, r._id.op, r._id.plan ?? '', JSON.stringify(r._id.cmd?.k ?? ''))
    }
    const d = results['dashboard (50 admins, every ~1 s, during scans)']
    if (d) log(`\n## Dashboard while scanning\n${d.ms.length} requests; latency ms ${JSON.stringify(stats(d.ms))}; results ${JSON.stringify(d.codes)}`)

    if (!ONLY_A) {
    // ── phase B: burst — every active guard at the same moment (shift start / back online) ──
    const B = `B. burst: ${guards.length} scans sent at once`
    await runPhase(B, guards.length, () => Promise.all(guards.map(async (g) => rec(B, await call('POST', '/mobile/scans', scanBody(g, 0), g.h)))).then(() => undefined))

    // ── phase C: offline replay — each guard re-sends its last 4 scans (duplicates must be cheap) ──
    const sent = guards.map((g) => [0, 1, 2, 3].map((c) => scanBody(g, c)))
    await pool(guards.map((g, i) => [g, i] as const), 100, async ([g, i]) => { for (const b of sent[i]!) await call('POST', '/mobile/scans', b, g.h) })
    await runPhase('C. duplicate uploads (offline replay)', 100, () => pool(guards.map((g, i) => [g, i] as const), 100, async ([g, i]) => { for (const b of sent[i]!) rec('C. duplicate uploads (offline replay)', await call('POST', '/mobile/scans', b, g.h)) }))

    // ── phase D: reports on design-size history ──
    const from = new Date(Date.now() - HISTORY_DAYS * 86_400_000).toISOString().slice(0, 10)
    const to = new Date().toISOString().slice(0, 10)
    for (const [key, fmt] of [['site_patrol', 'json'], ['site_patrol', 'pdf'], ['checkpoint', 'xlsx'], ['client_compliance', 'pdf']] as const) {
      const r = await call('GET', `/reports/${key}?from=${from}&to=${to}&format=${fmt}`, undefined, agencies[0]!.auth)
      log(`Report ${key} (${fmt}), ${HISTORY_DAYS} days, 2 sites: ${r.status} in ${Math.round(r.ms)} ms`)
    }

    }
    // ── checks ──
    const counted = await db.collection('rounds').countDocuments({ routeName: 'Night Round A', status: { $in: ['completed', 'in_progress', 'late'] } })
    const scansLive = await db.collection('scans').countDocuments({ guardName: { $regex: /^Guard / } })
    log(`\nChecks: ${counted} of ${ACTIVE * 2} live rounds completed / in progress; ${scansLive} live scan records (expected ${ONLY_A ? guards.length * 4 : guards.length * 9}: A ${guards.length * 4} + B ${guards.length} + first upload before C ${guards.length * 4}; the C repeats added none)`)
    const mem = (await call('GET', '/health')).status
    log(`API still healthy after the run: ${mem === 200 ? 'yes' : `no (${mem})`}. Total run ${Math.round((Date.now() - t0) / 1000)} s.`)
    await client.close()
    if (!PROFILE && ACTIVE === 50) writeFileSync('load/RESULTS.md', `${lines.join('\n')}\n\nThese are measurements of one run on a developer PC, not a guaranteed capacity. Production (dedicated server, MongoDB on its own disk) will differ.\n`)
  } finally {
    if (api && api.exitCode === null) { const done = new Promise((r) => api!.once('exit', r)); if (PROFILE) api.stdin!.write('stop' + String.fromCharCode(10)); else api.kill(); await Promise.race([done, new Promise((r) => setTimeout(r, 15_000))]); api.kill() }
    await mongo.stop()
  }
}

main().catch((err) => { console.error(err); process.exit(1) })
