import { Router, type Request, type Response } from 'express'
import { createHash, randomBytes } from 'node:crypto'
import { z } from 'zod'
import { HANDOVER_CHECKLIST } from '@jgp/shared'
import { runUnscoped, runWithTenant } from '../db/tenantContext'
import { Alert } from '../models/Alert'
import { Attendance } from '../models/Attendance'
import { Incident } from '../models/Incident'
import { Round } from '../models/Round'
import { Site } from '../models/Site'
import { Handover, Sos, Watcher } from '../models/Sos'
import { User } from '../models/User'
import { authenticate, requirePermission } from '../middleware/auth'
import { validateBody } from '../middleware/validate'
import { audit } from '../services/audit.service'
import { assertSiteAccess, siteScope } from '../services/siteAccess'
import { sosChanged, wakeOfflineResponders, waitAlarms, type Watching } from '../services/sos.service'
import { asyncHandler } from '../utils/asyncHandler'
import { AppError } from '../utils/AppError'

const id = (x: unknown) => String(x)
const gps = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), acc: z.number().min(0).max(100_000), mock: z.boolean().optional() })

export const sosView = (s: Record<string, any>, opts: { events?: boolean } = {}) => ({
  id: id(s._id), siteId: id(s.siteId), guardId: id(s.guardId), guardName: s.guardName ?? null, at: s.at, receivedAt: s.receivedAt, offline: Boolean(s.offline),
  lat: s.lat ?? null, lng: s.lng ?? null, acc: s.acc ?? null, status: s.status, level: s.level ?? 0,
  deliveredAt: s.deliveredAt ?? null, ackAt: s.ackAt ?? null, ackByName: s.ackByName ?? null,
  resolvedAt: s.resolvedAt ?? null, resolvedByName: s.resolvedByName ?? null, resolvedNote: s.resolvedNote ?? null, guardSafeAt: s.guardSafeAt ?? null,
  ...(opts.events ? { events: (s.events ?? []).map((e: any) => ({ kind: e.kind, at: e.at, byName: e.byName ?? null, note: e.note ?? null })) } : {}),
})

/* ───────────── Guard: SOS fast path (E1, E2) ───────────── */

export const sosBody = z.object({ clientId: z.string().min(8).max(64), at: z.coerce.date(), gps: gps.optional(), via: z.enum(['button', 'volume']).optional() }).strict()

/** Smallest possible path: one find (idempotency), one duty lookup, one insert, then wake the watchers. */
export async function raiseSos(req: Request, b: z.infer<typeof sosBody>) {
  const me = req.user!
  const dup = await Sos.findOne({ clientId: b.clientId }).lean()
  if (dup) return dup
  const now = new Date()
  const duty = await Attendance.findOne({ guardId: me.id, status: 'on_duty' }, { siteId: 1 }).lean()
  const siteId = duty ? id(duty.siteId) : me.siteIds[0]
  if (!siteId) throw new AppError(409, 'NO_SITE', 'No site is assigned to you.')
  const offline = now.getTime() - b.at.getTime() > 60_000
  const at = offline && b.at < now ? b.at : now
  const s = await Sos.create({
    clientId: b.clientId, siteId, guardId: me.id, guardName: me.name, at, receivedAt: now, offline, lat: b.gps?.lat, lng: b.gps?.lng, acc: b.gps?.acc,
    events: [{ kind: 'raised', at, byName: me.name, note: [offline ? 'sent later (no internet when pressed)' : '', b.gps?.mock ? 'fake location app on' : '', b.via === 'volume' ? 'pressed Volume Up 3 times' : ''].filter(Boolean).join(' · ') || undefined }],
  })
  sosChanged(me.tenantId)
  void wakeOfflineResponders(me.tenantId, id(s._id))
  void Alert.create({ siteId, kind: 'sos', sosId: s._id, at, text: `SOS from ${me.name}` }).catch(() => undefined)
  void audit(req, { tenantId: me.tenantId, action: 'sos.raised', targetType: 'sos', targetId: id(s._id), meta: { offline } }).catch(() => undefined)
  return s.toObject()
}

export async function ownSos(req: Request, sosId: string) {
  const s = await Sos.findById(sosId)
  if (!s || id(s.guardId) !== req.user!.id) throw AppError.notFound('SOS')
  return s
}

/** Location follows the SOS (the hold must not wait for a GPS fix). Keeps the most accurate fix. */
export async function sosLocation(req: Request, sosId: string, g: z.infer<typeof gps>) {
  const s = await ownSos(req, sosId)
  if (s.acc == null || g.acc < s.acc) {
    s.lat = g.lat; s.lng = g.lng; s.acc = g.acc
    s.events.push({ kind: 'location', at: new Date(), note: `±${Math.round(g.acc)} m${g.mock ? ' · fake location app on' : ''}` })
    await s.save()
    sosChanged(req.user!.tenantId)
  }
  return s.toObject()
}

/** "I am safe" is noted for the supervisor; it does not stop the alarm (a guard can be forced to press it). */
export async function sosSafe(req: Request, sosId: string) {
  const s = await ownSos(req, sosId)
  if (!s.guardSafeAt && s.status !== 'resolved') {
    s.guardSafeAt = new Date()
    s.events.push({ kind: 'guard_safe', at: s.guardSafeAt, byName: req.user!.name })
    await s.save()
    sosChanged(req.user!.tenantId)
  }
  return s.toObject()
}

/* ───────────── Supervisor / admin ───────────── */

export const sosRouter = Router()

/** Alarm service on the supervisor phone: long-lived watch key in X-Watch-Token (no JWT — it runs with the app closed). */
sosRouter.get('/wait', asyncHandler(async (req, res) => {
  const tok = String(req.headers['x-watch-token'] ?? '')
  if (tok.length < 20) throw AppError.unauthorized()
  const w = await runUnscoped(() => Watcher.findOne({ tokenHash: hash(tok), revokedAt: null }).lean())
  if (!w) throw AppError.unauthorized('Watch stopped', 'WATCH_REVOKED')
  const u = await runWithTenant(id(w.tenantId), () => User.findById(w.userId, { role: 1, status: 1, siteIds: 1 }).lean())
  if (!u || u.status !== 'active' || (u.role !== 'supervisor' && u.role !== 'agency_admin')) throw AppError.unauthorized('Watch stopped', 'WATCH_REVOKED')
  void runWithTenant(id(w.tenantId), () => Watcher.updateOne({ _id: w._id }, { lastSeenAt: new Date() })).catch(() => undefined)
  await answerWait(req, res, { id: id(u._id), tenantId: id(w.tenantId), role: u.role as Watching['role'], siteIds: (u.siteIds ?? []).map(String) })
}))

async function answerWait(req: Request, res: Response, w: Watching) {
  let closed = false
  const fns: Array<() => void> = []
  res.on('close', () => { closed = true; fns.forEach((f) => f()) })
  const waitSec = Math.min(25, Math.max(0, Number(req.query.wait ?? 25)))
  const r = await waitAlarms(w, typeof req.query.etag === 'string' ? req.query.etag : undefined, { get closed() { return closed }, onClose: (f) => fns.push(f) }, waitSec)
  if (!r || closed) return
  res.json({ ok: true, ...r })
}

const hash = (t: string) => createHash('sha256').update(t).digest('hex')

sosRouter.use(authenticate, requirePermission('sos.respond'))

/** Web dashboard: same long-poll with the normal login. */
sosRouter.get('/live', asyncHandler(async (req, res) => {
  const me = req.user!
  await answerWait(req, res, { id: me.id, tenantId: me.tenantId, role: me.role as Watching['role'], siteIds: me.siteIds })
}))

/** Turn the alarm on for this phone: returns the watch key once (only its hash is stored). */
sosRouter.post('/watch', validateBody(z.object({ deviceUid: z.string().max(120).optional() }).strict()), asyncHandler(async (req, res) => {
  const me = req.user!
  const deviceUid = (req.body as { deviceUid?: string }).deviceUid
  if (deviceUid) await Watcher.updateMany({ userId: me.id, deviceUid, revokedAt: null }, { revokedAt: new Date() })
  const token = `jgw_${randomBytes(32).toString('base64url')}`
  await Watcher.create({ userId: me.id, tokenHash: hash(token), deviceUid, lastSeenAt: new Date() })
  await audit(req, { tenantId: me.tenantId, action: 'sos.watch_on', targetType: 'user', targetId: me.id, meta: { deviceUid } })
  res.status(201).json({ ok: true, token })
}))

sosRouter.delete('/watch', asyncHandler(async (req, res) => {
  const me = req.user!
  const r = await Watcher.updateMany({ userId: me.id, revokedAt: null }, { revokedAt: new Date() })
  res.json({ ok: true, stopped: r.modifiedCount })
}))

sosRouter.get('/', asyncHandler(async (req, res) => {
  const scope = siteScope(req)
  const days = Math.min(365, Math.max(1, Number(req.query.days ?? 30)))
  const since = new Date(Date.now() - days * 86_400_000)
  const list = await Sos.find({ ...(scope ? { siteId: { $in: scope } } : {}), $or: [{ status: { $ne: 'resolved' } }, { at: { $gte: since } }] }).sort({ at: -1 }).limit(300).lean()
  const [guards, sites] = await Promise.all([
    User.find({ _id: { $in: [...new Set(list.map((s) => id(s.guardId)))] } }, { phone: 1 }).lean(),
    Site.find({ _id: { $in: [...new Set(list.map((s) => id(s.siteId)))] } }, { name: 1 }).lean(),
  ])
  res.json({ ok: true, sos: list.map((s) => ({ ...sosView(s, { events: true }), guardPhone: guards.find((g) => id(g._id) === id(s.guardId))?.phone ?? null, siteName: sites.find((x) => id(x._id) === id(s.siteId))?.name ?? '' })) })
}))

async function staffSos(req: Request) {
  const s = await Sos.findById(req.params.id)
  if (!s) throw AppError.notFound('SOS')
  assertSiteAccess(req, id(s.siteId))
  return s
}

sosRouter.post('/:id/ack', validateBody(z.object({ note: z.string().trim().max(300).optional() }).strict()), asyncHandler(async (req, res) => {
  const me = req.user!
  const s = await staffSos(req)
  if (s.status === 'open') {
    const now = new Date()
    s.status = 'acknowledged'; s.ackAt = now; s.ackBy = me.id as never; s.ackByName = me.name
    s.events.push({ kind: 'acknowledged', at: now, byName: me.name, note: (req.body as { note?: string }).note })
    await s.save()
    await Alert.updateMany({ sosId: s._id, ackAt: null }, { ackAt: now, ackBy: me.id, ackByName: me.name })
    await audit(req, { tenantId: me.tenantId, action: 'sos.acknowledged', targetType: 'sos', targetId: id(s._id), meta: { afterSec: Math.round((now.getTime() - s.receivedAt.getTime()) / 1000) } })
    sosChanged(me.tenantId)
  }
  res.json({ ok: true, sos: sosView(s.toObject(), { events: true }) })
}))

sosRouter.post('/:id/resolve', validateBody(z.object({ note: z.string().trim().min(3).max(500) }).strict()), asyncHandler(async (req, res) => {
  const me = req.user!
  const s = await staffSos(req)
  if (s.status === 'resolved') throw new AppError(409, 'ALREADY_RESOLVED', 'This SOS is already closed.')
  const now = new Date()
  const note = (req.body as { note: string }).note
  if (s.status === 'open') { s.ackAt = now; s.ackBy = me.id as never; s.ackByName = me.name; s.events.push({ kind: 'acknowledged', at: now, byName: me.name }) }
  s.status = 'resolved'; s.resolvedAt = now; s.resolvedBy = me.id as never; s.resolvedByName = me.name; s.resolvedNote = note
  s.events.push({ kind: 'resolved', at: now, byName: me.name, note })
  await s.save()
  await Alert.updateMany({ sosId: s._id, ackAt: null }, { ackAt: now, ackBy: me.id, ackByName: me.name })
  await audit(req, { tenantId: me.tenantId, action: 'sos.resolved', targetType: 'sos', targetId: id(s._id) })
  sosChanged(me.tenantId)
  res.json({ ok: true, sos: sosView(s.toObject(), { events: true }) })
}))

/* ───────────── Duty handover (kit 14) ───────────── */

export const handoverBody = z.object({
  clientId: z.string().min(8).max(64),
  toId: z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(),
  notes: z.string().trim().max(1000).optional(),
  checklist: z.array(z.enum(HANDOVER_CHECKLIST)).max(HANDOVER_CHECKLIST.length).default([]),
  at: z.coerce.date(),
}).strict()

export const handoverView = (h: Record<string, any>) => ({
  id: id(h._id), siteId: id(h.siteId), fromId: id(h.fromId), fromName: h.fromName ?? null, toId: h.toId ? id(h.toId) : null, toName: h.toName ?? null,
  notes: h.notes ?? null, checklist: h.checklist ?? [], stats: h.stats ?? null, at: h.at, seenAt: h.seenAt ?? null,
})

async function dutyStats(guardId: string, siteId: string, since: Date, now: Date) {
  const [rounds, incidents] = await Promise.all([
    Round.find({ siteId, dueAt: { $gte: since, $lte: now }, status: { $ne: 'cancelled' } }, { status: 1 }).lean(),
    Incident.countDocuments({ guardId, at: { $gte: since } }),
  ])
  return { roundsDone: rounds.filter((r) => r.status === 'completed' || r.status === 'late').length, roundsTotal: rounds.length, incidents, minutes: Math.max(0, Math.round((now.getTime() - since.getTime()) / 60_000)) }
}

/** Handover screen data: this duty's numbers, who can take over, and any note left for me. */
export async function handoverPrep(req: Request) {
  const me = req.user!
  const now = new Date()
  const duty = await Attendance.findOne({ guardId: me.id, status: 'on_duty' }).lean()
  const siteId = duty ? id(duty.siteId) : me.siteIds[0]
  if (!siteId) return { stats: null, guards: [], incoming: null }
  const [stats, guards, onDuty, incoming] = await Promise.all([
    duty?.in?.at ? dutyStats(me.id, siteId, duty.in.at, now) : Promise.resolve(null),
    User.find({ role: 'guard', status: 'active', siteIds: siteId, _id: { $ne: me.id } }, { name: 1 }).sort({ name: 1 }).limit(50).lean(),
    Attendance.find({ siteId, status: 'on_duty', guardId: { $ne: me.id } }, { guardId: 1 }).lean(),
    Handover.findOne({ siteId, fromId: { $ne: me.id }, at: { $gte: new Date(now.getTime() - 18 * 3_600_000) }, $or: [{ toId: me.id }, { toId: null }] }).sort({ at: -1 }).lean(),
  ])
  const on = new Set(onDuty.map((a) => id(a.guardId)))
  return {
    stats,
    guards: guards.map((g) => ({ id: id(g._id), name: g.name, onDuty: on.has(id(g._id)) })).sort((a, b) => Number(b.onDuty) - Number(a.onDuty)),
    incoming: incoming ? handoverView(incoming) : null,
  }
}

export async function saveHandover(req: Request, b: z.infer<typeof handoverBody>) {
  const me = req.user!
  const dup = await Handover.findOne({ clientId: b.clientId }).lean()
  if (dup) return dup
  const duty = await Attendance.findOne({ guardId: me.id, status: 'on_duty' }).lean()
  const siteId = duty ? id(duty.siteId) : me.siteIds[0]
  if (!siteId) throw new AppError(409, 'NO_SITE', 'No site is assigned to you.')
  let toName: string | undefined
  if (b.toId) {
    const to = await User.findOne({ _id: b.toId, role: 'guard', siteIds: siteId }, { name: 1 }).lean()
    if (!to) throw AppError.badRequest('That guard is not on this site', 'BAD_GUARD')
    toName = to.name
  }
  const now = new Date()
  const h = await Handover.create({
    clientId: b.clientId, siteId, fromId: me.id, fromName: me.name, toId: b.toId ?? undefined, toName, notes: b.notes, checklist: b.checklist,
    stats: duty?.in?.at ? await dutyStats(me.id, siteId, duty.in.at, now) : undefined, at: b.at > now ? now : b.at,
  })
  await audit(req, { tenantId: me.tenantId, action: 'handover.saved', targetType: 'handover', targetId: id(h._id), meta: { toId: b.toId ?? null } })
  return h.toObject()
}

export async function handoverSeen(req: Request, handoverId: string) {
  const me = req.user!
  const h = await Handover.findOne({ _id: handoverId, siteId: { $in: me.siteIds } })
  if (!h) throw AppError.notFound('Handover')
  if (!h.seenAt && id(h.fromId) !== me.id) { h.seenAt = new Date(); await h.save() }
  return h.toObject()
}

export const handoversRouter = Router()
handoversRouter.use(authenticate, requirePermission('attendance.view'))
handoversRouter.get('/', asyncHandler(async (req, res) => {
  const scope = siteScope(req)
  const siteId = typeof req.query.siteId === 'string' ? req.query.siteId : undefined
  if (siteId) assertSiteAccess(req, siteId)
  const days = Math.min(365, Math.max(1, Number(req.query.days ?? 14)))
  const list = await Handover.find({ ...(siteId ? { siteId } : scope ? { siteId: { $in: scope } } : {}), at: { $gte: new Date(Date.now() - days * 86_400_000) } }).sort({ at: -1 }).limit(300).lean()
  res.json({ ok: true, handovers: list.map(handoverView) })
}))

