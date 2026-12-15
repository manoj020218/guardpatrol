import { Router, type Request } from 'express'
import { createHash, randomBytes } from 'node:crypto'
import { runUnscoped, runWithTenant } from '../db/tenantContext'
import { Attendance } from '../models/Attendance'
import { Watcher } from '../models/Sos'
import { audit } from '../services/audit.service'
import { noteRing, phoneSeen, phoneShutdown, ringEtag, ringFor } from '../services/dutyWatch.service'
import { sosChanged, waitTenantChange } from '../services/sos.service'
import { asyncHandler } from '../utils/asyncHandler'
import { User } from '../models/User'
import { raiseSos } from './sos.routes'
import { AppError } from '../utils/AppError'

const hash = (t: string) => createHash('sha256').update(t).digest('hex')

/** Guard phone on duty: register the background service (called right after check-in). */
export async function newDutyWatch(req: Request, deviceUid?: string) {
  const me = req.user!
  await Watcher.updateMany({ userId: me.id, kind: 'duty', revokedAt: null }, { revokedAt: new Date() })
  const token = `jgd_${randomBytes(32).toString('base64url')}`
  await Watcher.create({ userId: me.id, kind: 'duty', tokenHash: hash(token), deviceUid })
  return token
}

/** Resolves the duty watch key → (tenant, guard, open duty). No duty → the phone service stops itself. */
async function dutyOf(req: Request) {
  const tok = String(req.headers['x-watch-token'] ?? '')
  if (tok.length < 20) throw AppError.unauthorized()
  const w = await runUnscoped(() => Watcher.findOne({ tokenHash: hash(tok), kind: 'duty', revokedAt: null }).lean())
  if (!w) throw AppError.unauthorized('Watch stopped', 'WATCH_REVOKED')
  const tenantId = String(w.tenantId)
  const att = await runWithTenant(tenantId, () => Attendance.findOne({ guardId: w.userId, status: 'on_duty' }).lean())
  return { tenantId, att, w }
}

export const dutyWatchRouter = Router()

/** Long-poll (≤ 50 s). Every call is also the phone's "I am alive". Answers at once when the ring state changes. */
dutyWatchRouter.get('/wait', asyncHandler(async (req, res) => {
  const { tenantId, att, w } = await dutyOf(req)
  if (!att) {
    await runWithTenant(tenantId, () => Watcher.updateOne({ _id: w._id }, { revokedAt: new Date() }))
    return void res.json({ ok: true, onDuty: false, ring: null })
  }
  let closed = false
  const fns: Array<() => void> = []
  res.on('close', () => { closed = true; fns.forEach((f) => f()) })
  const now = new Date()
  await runWithTenant(tenantId, () => phoneSeen(att, now))
  const etag = typeof req.query.etag === 'string' ? req.query.etag : ''
  const waitMs = Math.min(50, Math.max(0, Number(req.query.wait ?? 50))) * 1000
  let ring = await runWithTenant(tenantId, () => ringFor(att, now))
  if (etag && ringEtag(ring) === etag && waitMs) {
    await waitTenantChange(tenantId, waitMs, (f) => fns.push(f))
    if (closed) return
    const fresh = await runWithTenant(tenantId, () => Attendance.findById(att._id).lean())
    if (!fresh || fresh.status !== 'on_duty') return void res.json({ ok: true, onDuty: false, ring: null })
    ring = await runWithTenant(tenantId, () => ringFor(fresh, new Date()))
  }
  await runWithTenant(tenantId, () => noteRing(att, ring, new Date()))
  if (!closed) res.json({ ok: true, onDuty: true, etag: ringEtag(ring), ring })
}))

/** Guard pressed "I'm awake" (notification or app): stops the ring; it comes back if still no scan. */
dutyWatchRouter.post('/awake', asyncHandler(async (req, res) => {
  const { tenantId, att } = await dutyOf(req)
  if (att) {
    await runWithTenant(tenantId, () => Attendance.updateOne({ _id: att._id }, { $set: { 'wake.awakeAt': new Date() } }))
    sosChanged(tenantId)
  }
  res.json({ ok: true })
}))

/** Phone is being switched off (Android shutdown broadcast) — best effort, a few seconds at most. */
dutyWatchRouter.post('/shutdown', asyncHandler(async (req, res) => {
  const { tenantId, att } = await dutyOf(req)
  if (att) await runWithTenant(tenantId, () => phoneShutdown(att, new Date()))
  res.json({ ok: true })
}))

/**
 * SOS from the phone's background service (Volume Up pressed 3 times while on duty, app closed or screen locked).
 * Same SOS as the app's button; the guard is known from the duty watch key. Idempotent by clientId.
 */
dutyWatchRouter.post('/sos', asyncHandler(async (req, res) => {
  const clientId = typeof req.body?.clientId === 'string' && /^[\w-]{8,64}$/.test(req.body.clientId) ? req.body.clientId : null
  if (!clientId) throw AppError.badRequest('clientId needed', 'BAD_REQUEST')
  const { tenantId, att, w } = await dutyOf(req)
  if (!att) throw AppError.conflict('You are not on duty.', 'NOT_ON_DUTY')
  const sos = await runWithTenant(tenantId, async () => {
    const u = await User.findById(w.userId, { name: 1, role: 1, siteIds: 1, status: 1 }).lean()
    if (!u || u.status !== 'active') throw AppError.unauthorized('Account not active', 'ACCOUNT_INACTIVE')
    const fake = { ...req, user: { id: String(u._id), tenantId, role: u.role, name: u.name, siteIds: (u.siteIds ?? []).map(String) } } as unknown as Request
    return raiseSos(fake, { clientId, at: new Date(), via: 'volume' })
  })
  res.status(201).json({ ok: true, sosId: String(sos._id) })
}))

/** Supervisor / admin: ring this guard's phone now. */
export async function wakeGuard(req: Request, attendanceId: string) {
  const me = req.user!
  const att = await Attendance.findById(attendanceId)
  if (!att || att.status !== 'on_duty') throw AppError.notFound('Duty')
  if (me.role !== 'agency_admin' && !me.siteIds.includes(String(att.siteId))) throw AppError.forbidden('Not your site')
  att.set('wake.requestAt', new Date())
  att.set('wake.requestByName', me.name)
  await att.save()
  sosChanged(me.tenantId)
  await audit(req, { tenantId: me.tenantId, action: 'duty.wake', targetType: 'attendance', targetId: String(att._id), actorLabel: me.name, meta: { guard: att.guardName } })
  return att.toObject()
}
