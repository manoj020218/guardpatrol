import { Router } from 'express'
import { z } from 'zod'
import { CODE_RE, DEFAULT_SCHEDULE, localDate, planRounds, scheduleError, type RouteSchedule } from '@jgp/shared'
import { Alert } from '../models/Alert'
import { Checkpoint } from '../models/Checkpoint'
import { Round } from '../models/Round'
import { Route } from '../models/Route'
import { Scan } from '../models/Scan'
import { Site } from '../models/Site'
import { Tenant } from '../models/Tenant'
import { authenticate, requirePermission } from '../middleware/auth'
import { requireWritableSubscription } from '../middleware/subscriptionGate'
import { validateBody } from '../middleware/validate'
import { audit } from '../services/audit.service'
import { newToken, replanRoute, roundView, scanView, syncRounds } from '../services/patrol.service'
import { assertSiteAccess, siteScope } from '../services/siteAccess'
import { asyncHandler } from '../utils/asyncHandler'
import { AppError } from '../utils/AppError'
import { objectId } from '../utils/zod'

const id = (x: unknown) => String(x)
const manage = [requirePermission('patrols.manage'), requireWritableSubscription] as const

/* ───────────── Checkpoints (kit A3) ───────────── */

export const checkpointsRouter = Router()
checkpointsRouter.use(authenticate)

const cpBody = z.object({
  siteId: objectId,
  code: z.string().trim().toUpperCase().regex(CODE_RE, 'Code: capital letters, digits and "-", up to 12'),
  name: z.string().trim().min(2).max(80),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  radiusM: z.number().int().min(5).max(500).optional(),
  critical: z.boolean().optional(),
  indoor: z.boolean().optional(),
}).strict()

/** The token goes only to people who may print labels (patrols.manage). */
const cpView = (c: Record<string, any>, withToken: boolean) => ({
  id: id(c._id), siteId: id(c.siteId), code: c.code, name: c.name, lat: c.lat, lng: c.lng, radiusM: c.radiusM, critical: c.critical, indoor: c.indoor,
  version: c.version, revoked: c.revoked, replacedAt: c.replacedAt ?? null, ...(withToken ? { token: c.token } : {}),
})

checkpointsRouter.get('/', requirePermission('sites.view'), asyncHandler(async (req, res) => {
  const siteId = typeof req.query.siteId === 'string' ? req.query.siteId : null
  if (siteId) assertSiteAccess(req, siteId)
  const scope = siteScope(req)
  const list = await Checkpoint.find({ status: 'active', ...(siteId ? { siteId } : scope ? { siteId: { $in: scope } } : {}) }).sort({ code: 1 }).lean()
  const t = await Tenant.findById(req.user!.tenantId, { limits: 1 }).lean()
  const used = await Checkpoint.countDocuments({ status: 'active' })
  const withToken = req.user!.role === 'agency_admin'
  res.json({ ok: true, checkpoints: list.map((c) => cpView(c, withToken)), used, limit: t?.limits.checkpoints ?? 0 })
}))

checkpointsRouter.post('/', ...manage, validateBody(cpBody), asyncHandler(async (req, res) => {
  const b = req.body as z.infer<typeof cpBody>
  if (!(await Site.exists({ _id: b.siteId, status: 'active' }))) throw AppError.notFound('Site')
  const t = await Tenant.findById(req.user!.tenantId, { limits: 1 }).lean()
  if (t && (await Checkpoint.countDocuments({ status: 'active' })) >= t.limits.checkpoints) throw AppError.limit(`Your plan allows ${t.limits.checkpoints} checkpoints.`)
  if (await Checkpoint.exists({ code: b.code })) throw AppError.conflict(`Code ${b.code} is already used`, 'CODE_TAKEN')
  const c = await Checkpoint.create({ ...b, token: newToken(b.code) })
  await audit(req, { tenantId: req.user!.tenantId, action: 'checkpoint.created', targetType: 'checkpoint', targetId: id(c._id), meta: { code: b.code } })
  res.status(201).json({ ok: true, checkpoint: cpView(c.toObject(), true) })
}))

checkpointsRouter.patch('/:id', ...manage, validateBody(cpBody.omit({ siteId: true, code: true }).partial().strict()), asyncHandler(async (req, res) => {
  const c = await Checkpoint.findOne({ _id: req.params.id, status: 'active' })
  if (!c) throw AppError.notFound('Checkpoint')
  c.set(req.body)
  await c.save()
  await audit(req, { tenantId: req.user!.tenantId, action: 'checkpoint.updated', targetType: 'checkpoint', targetId: id(c._id), meta: { fields: Object.keys(req.body) } })
  res.json({ ok: true, checkpoint: cpView(c.toObject(), true) })
}))

/** New label: new token, old one refused from now on (C1). Also re-enables a revoked label. */
checkpointsRouter.post('/:id/replace', ...manage, asyncHandler(async (req, res) => {
  const c = await Checkpoint.findOne({ _id: req.params.id, status: 'active' })
  if (!c) throw AppError.notFound('Checkpoint')
  c.oldTokens.push(c.token)
  c.token = newToken(c.code)
  c.version += 1
  c.revoked = false
  c.replacedAt = new Date()
  await c.save()
  await audit(req, { tenantId: req.user!.tenantId, action: 'checkpoint.replaced', targetType: 'checkpoint', targetId: id(c._id), meta: { version: c.version } })
  res.json({ ok: true, checkpoint: cpView(c.toObject(), true) })
}))

checkpointsRouter.post('/:id/revoke', ...manage, asyncHandler(async (req, res) => {
  const c = await Checkpoint.findOneAndUpdate({ _id: req.params.id, status: 'active' }, { revoked: true }, { new: true }).lean()
  if (!c) throw AppError.notFound('Checkpoint')
  await audit(req, { tenantId: req.user!.tenantId, action: 'checkpoint.revoked', targetType: 'checkpoint', targetId: id(c._id) })
  res.json({ ok: true, checkpoint: cpView(c, true) })
}))

checkpointsRouter.delete('/:id', ...manage, asyncHandler(async (req, res) => {
  const c = await Checkpoint.findOne({ _id: req.params.id, status: 'active' })
  if (!c) throw AppError.notFound('Checkpoint')
  c.status = 'archived'
  c.oldTokens.push(c.token)
  c.code = `${c.code.slice(0, 5)}~${id(c._id).slice(-6)}`.toUpperCase() // frees the code
  await c.save()
  const routes = await Route.find({ 'stops.checkpointId': c._id }, { _id: 1 }).lean()
  await Route.updateMany({ 'stops.checkpointId': c._id }, { $pull: { stops: { checkpointId: c._id } } })
  for (const r of routes) await replanRoute(id(r._id))
  await audit(req, { tenantId: req.user!.tenantId, action: 'checkpoint.deleted', targetType: 'checkpoint', targetId: id(c._id) })
  res.json({ ok: true })
}))

/* ───────────── Routes + schedule (kit A4) ───────────── */

export const routesRouter = Router()
routesRouter.use(authenticate)

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const scheduleBody = z.object({
  start: hhmm, end: hhmm, everyMin: z.number().int().nullable(), times: z.array(hhmm).max(48).default([]),
  graceMin: z.number().int(), minMin: z.number().int(), maxMin: z.number().int(), days: z.array(z.number().int().min(0).max(6)).max(7).default([]),
  randomExtra: z.number().int(),
}).strict().superRefine((s, ctx) => { const e = scheduleError(s as RouteSchedule); if (e) ctx.addIssue({ code: 'custom', message: e }) })
const routeBody = z.object({
  siteId: objectId,
  name: z.string().trim().min(2).max(80),
  ordered: z.boolean().default(true),
  stops: z.array(z.object({ checkpointId: objectId, mandatory: z.boolean().default(true) }).strict()).min(1).max(100),
  schedule: scheduleBody,
  active: z.boolean().optional(),
}).strict()

const routeView = (r: Record<string, any>) => ({
  id: id(r._id), siteId: id(r.siteId), name: r.name, ordered: r.ordered, active: r.active,
  stops: (r.stops ?? []).map((s: any) => ({ checkpointId: id(s.checkpointId), mandatory: s.mandatory })), schedule: { ...DEFAULT_SCHEDULE, ...(r.schedule ?? {}) },
})

async function assertStops(siteId: string, stops: Array<{ checkpointId: string }>) {
  const ids = stops.map((s) => s.checkpointId)
  if (new Set(ids).size !== ids.length) throw AppError.badRequest('A checkpoint is in the route twice', 'DUPLICATE_STOP')
  const n = await Checkpoint.countDocuments({ _id: { $in: ids }, siteId, status: 'active' })
  if (n !== ids.length) throw AppError.badRequest('Every checkpoint must belong to this site', 'BAD_STOP')
}

routesRouter.get('/', requirePermission('patrols.view'), asyncHandler(async (req, res) => {
  const siteId = typeof req.query.siteId === 'string' ? req.query.siteId : null
  if (siteId) assertSiteAccess(req, siteId)
  const scope = siteScope(req)
  const list = await Route.find({ active: true, ...(siteId ? { siteId } : scope ? { siteId: { $in: scope } } : {}) }).sort({ name: 1 }).lean()
  res.json({ ok: true, routes: list.map(routeView) })
}))

routesRouter.post('/', ...manage, validateBody(routeBody), asyncHandler(async (req, res) => {
  const b = req.body as z.infer<typeof routeBody>
  if (!(await Site.exists({ _id: b.siteId, status: 'active' }))) throw AppError.notFound('Site')
  await assertStops(b.siteId, b.stops)
  if (await Route.exists({ siteId: b.siteId, name: b.name })) throw AppError.conflict('A route with this name exists at this site', 'NAME_TAKEN')
  const r = await Route.create(b)
  await syncRounds([id(r._id)])
  await audit(req, { tenantId: req.user!.tenantId, action: 'route.created', targetType: 'route', targetId: id(r._id) })
  res.status(201).json({ ok: true, route: routeView(r.toObject()) })
}))

routesRouter.patch('/:id', ...manage, validateBody(routeBody.omit({ siteId: true }).partial().strict()), asyncHandler(async (req, res) => {
  const r = await Route.findById(req.params.id)
  if (!r) throw AppError.notFound('Route')
  if (req.body.stops) await assertStops(id(r.siteId), req.body.stops)
  r.set(req.body)
  await r.save()
  await replanRoute(id(r._id))
  await audit(req, { tenantId: req.user!.tenantId, action: 'route.updated', targetType: 'route', targetId: id(r._id), meta: { fields: Object.keys(req.body) } })
  res.json({ ok: true, route: routeView(r.toObject()) })
}))

routesRouter.delete('/:id', ...manage, asyncHandler(async (req, res) => {
  const r = await Route.findByIdAndUpdate(req.params.id, { active: false, name: `${Date.now().toString(36)}~deleted` }, { new: true })
  if (!r) throw AppError.notFound('Route')
  await replanRoute(id(r._id)) // removes rounds not yet open
  await audit(req, { tenantId: req.user!.tenantId, action: 'route.deleted', targetType: 'route', targetId: id(r._id) })
  res.json({ ok: true })
}))

/** "Tonight's generated rounds" preview while editing (nothing saved). */
routesRouter.post('/preview', requirePermission('patrols.manage'), validateBody(z.object({ siteId: objectId, schedule: scheduleBody, date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), seed: z.string().max(40).optional() }).strict()), asyncHandler(async (req, res) => {
  const site = await Site.findById(req.body.siteId, { timezone: 1 }).lean()
  if (!site) throw AppError.notFound('Site')
  const date = req.body.date ?? localDate(new Date(), site.timezone)
  res.json({ ok: true, date, rounds: planRounds(date, req.body.schedule, site.timezone, req.body.seed ?? 'preview') })
}))

/* ───────────── Rounds, scans, alerts (monitor) ───────────── */

export const roundsRouter = Router()
roundsRouter.use(authenticate, requirePermission('patrols.view'))

roundsRouter.get('/', asyncHandler(async (req, res) => {
  const siteId = typeof req.query.siteId === 'string' && req.query.siteId ? req.query.siteId : null
  if (siteId) assertSiteAccess(req, siteId)
  const scope = siteScope(req)
  const date = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date) ? req.query.date : localDate(new Date())
  const now = new Date()
  const list = await Round.find({ shiftDate: date, ...(siteId ? { siteId } : scope ? { siteId: { $in: scope } } : {}) }).sort({ dueAt: 1 }).lean()
  res.json({ ok: true, date, rounds: list.map((r) => roundView(r, { now })) })
}))

roundsRouter.get('/scans', asyncHandler(async (req, res) => {
  const siteId = typeof req.query.siteId === 'string' && req.query.siteId ? req.query.siteId : null
  if (siteId) assertSiteAccess(req, siteId)
  const scope = siteScope(req)
  const result = typeof req.query.result === 'string' && ['verified', 'review', 'refused'].includes(req.query.result) ? req.query.result : null
  const list = await Scan.find({ ...(siteId ? { siteId } : scope ? { siteId: { $in: scope } } : {}), ...(result ? { result } : {}) }).sort({ at: -1 }).limit(100).lean()
  res.json({ ok: true, scans: list.map(scanView) })
}))

roundsRouter.get('/:id', asyncHandler(async (req, res) => {
  const r = await Round.findById(req.params.id).lean()
  if (!r) throw AppError.notFound('Round')
  assertSiteAccess(req, id(r.siteId))
  const scans = await Scan.find({ roundId: r._id }).sort({ at: 1 }).lean()
  res.json({ ok: true, round: roundView(r, { now: new Date() }), scans: scans.map(scanView) })
}))

export const alertsRouter = Router()
alertsRouter.use(authenticate, requirePermission('patrols.view'))

alertsRouter.get('/', asyncHandler(async (req, res) => {
  const scope = siteScope(req)
  const open = req.query.open !== '0'
  const list = await Alert.find({ ...(open ? { ackAt: { $exists: false } } : {}), ...(scope ? { siteId: { $in: scope } } : {}) }).sort({ at: -1 }).limit(100).lean()
  res.json({ ok: true, alerts: list.map((a) => ({ id: id(a._id), kind: a.kind, siteId: a.siteId ? id(a.siteId) : null, roundId: a.roundId ? id(a.roundId) : null, scanId: a.scanId ? id(a.scanId) : null, incidentId: a.incidentId ? id(a.incidentId) : null, text: a.text, at: a.at, ackByName: a.ackByName ?? null, ackAt: a.ackAt ?? null })) })
}))

alertsRouter.post('/:id/ack', asyncHandler(async (req, res) => {
  const a = await Alert.findById(req.params.id)
  if (!a) throw AppError.notFound('Alert')
  if (a.siteId) assertSiteAccess(req, id(a.siteId))
  if (!a.ackAt) { a.ackAt = new Date(); a.ackBy = req.user!.id as never; a.ackByName = req.user!.name; await a.save() }
  res.json({ ok: true })
}))
