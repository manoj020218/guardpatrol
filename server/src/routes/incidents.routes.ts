import { Router, type Request } from 'express'
import { z } from 'zod'
import { CATEGORY_LABEL, INCIDENT_CATEGORIES, INCIDENT_LIMITS, SEVERITIES, canMove, type IncidentCategory } from '@jgp/shared'
import { Alert } from '../models/Alert'
import { Attendance } from '../models/Attendance'
import { Incident } from '../models/Incident'
import { Media } from '../models/Media'
import { Tenant } from '../models/Tenant'
import { User } from '../models/User'
import { authenticate, requirePermission } from '../middleware/auth'
import { validateBody } from '../middleware/validate'
import { audit } from '../services/audit.service'
import { assertSiteAccess, siteScope } from '../services/siteAccess'
import { asyncHandler } from '../utils/asyncHandler'
import { AppError } from '../utils/AppError'
import { objectId } from '../utils/zod'

const id = (x: unknown) => String(x)

export const incidentView = (i: Record<string, any>, opts: { history?: boolean } = {}) => ({
  id: id(i._id), number: i.number, ref: `IN-${i.number}`, siteId: id(i.siteId), guardId: id(i.guardId), guardName: i.guardName ?? null,
  category: i.category, title: CATEGORY_LABEL[i.category as IncidentCategory] ?? i.category, severity: i.severity, note: i.note ?? null,
  at: i.at, offline: Boolean(i.offline), lat: i.lat ?? null, lng: i.lng ?? null, acc: i.acc ?? null, status: i.status,
  assignedTo: i.assignedTo ? id(i.assignedTo) : null, assignedName: i.assignedName ?? null, action: i.action ?? null,
  media: (i.media ?? []).map((m: any) => ({ n: m.n, kind: m.kind, mime: m.mime, size: m.size, durationSec: m.durationSec ?? null })).sort((a: any, b: any) => a.n - b.n),
  mediaExpected: i.mediaExpected ?? 0, complete: (i.media ?? []).length >= (i.mediaExpected ?? 0),
  ...(opts.history ? { history: (i.history ?? []).map((h: any) => ({ kind: h.kind, status: h.status ?? null, at: h.at, byName: h.byName ?? null, note: h.note ?? null })) } : {}),
})

/* ───────────── Guard (kit 10 / 11) ───────────── */

export const incidentBody = z.object({
  clientId: z.string().min(8).max(64),
  category: z.enum(INCIDENT_CATEGORIES),
  severity: z.enum(SEVERITIES),
  note: z.string().trim().max(INCIDENT_LIMITS.noteChars).optional(),
  at: z.coerce.date(),
  gps: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), acc: z.number().min(0).max(100_000), mock: z.boolean().optional() }).optional(),
  mediaCount: z.number().int().min(0).max(INCIDENT_LIMITS.photos + 1).default(0),
}).strict()

export async function reportIncident(req: Request, b: z.infer<typeof incidentBody>) {
  const me = req.user!
  const dup = await Incident.findOne({ clientId: b.clientId }).lean()
  if (dup) return dup
  const now = new Date()
  if (b.at.getTime() > now.getTime() + 5 * 60_000) throw new AppError(400, 'CLOCK_AHEAD', 'Phone clock is ahead. Set automatic time on the phone.')
  const duty = await Attendance.findOne({ guardId: me.id, status: 'on_duty' }, { siteId: 1 }).lean()
  const siteId = duty ? id(duty.siteId) : me.siteIds[0]
  if (!siteId) throw new AppError(409, 'NO_SITE', 'No site is assigned to you. Ask your supervisor.')
  const t = await Tenant.findByIdAndUpdate(me.tenantId, { $inc: { incidentSeq: 1 } }, { new: true, projection: { incidentSeq: 1 } }).lean()
  const offline = now.getTime() - b.at.getTime() > 2 * 60_000
  const i = await Incident.create({
    number: t!.incidentSeq, clientId: b.clientId, siteId, guardId: me.id, guardName: me.name, category: b.category, severity: b.severity, note: b.note,
    at: offline ? b.at : now, receivedAt: now, offline, lat: b.gps?.lat, lng: b.gps?.lng, acc: b.gps?.acc, mediaExpected: b.mediaCount,
    history: [{ kind: 'reported', status: 'open', at: offline ? b.at : now, byId: me.id, byName: me.name, note: b.gps ? `GPS ±${Math.round(b.gps.acc)} m${b.gps.mock ? ' · fake location app on' : ''}${offline ? ' · sent later (offline)' : ''}` : offline ? 'sent later (offline)' : 'no GPS' }],
  })
  if (b.severity === 'high' || b.severity === 'critical' || b.category === 'fire' || b.category === 'medical') {
    await Alert.create({ siteId, kind: 'incident', incidentId: i._id, at: now, text: `IN-${i.number} ${CATEGORY_LABEL[b.category]} (${b.severity}) reported by ${me.name}` })
  }
  await audit(req, { tenantId: me.tenantId, action: 'incident.reported', targetType: 'incident', targetId: id(i._id), meta: { category: b.category, severity: b.severity } })
  return i.toObject()
}

export const mediaBody = z.object({
  n: z.number().int().min(0).max(INCIDENT_LIMITS.photos),
  kind: z.enum(['photo', 'voice']),
  mime: z.enum(['image/jpeg', 'image/webp', 'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/aac']),
  data: z.string().regex(/^[A-Za-z0-9+/=]+$/).max(Math.ceil((INCIDENT_LIMITS.voiceBytes * 4) / 3) + 8),
  durationSec: z.number().min(0).max(INCIDENT_LIMITS.voiceSec + 5).optional(),
}).strict()

/** One photo / voice note of the guard's own incident. Idempotent per (incident, n). */
export async function addIncidentMedia(req: Request, incidentId: string, b: z.infer<typeof mediaBody>) {
  const i = await Incident.findOne({ _id: incidentId, guardId: req.user!.id })
  if (!i) throw AppError.notFound('Incident')
  if ((b.kind === 'photo') !== b.mime.startsWith('image/')) throw AppError.badRequest('Type does not match the file', 'BAD_MEDIA')
  const data = Buffer.from(b.data, 'base64')
  if (data.length > (b.kind === 'photo' ? INCIDENT_LIMITS.photoBytes : INCIDENT_LIMITS.voiceBytes)) throw AppError.badRequest('File is too big', 'MEDIA_TOO_BIG')
  await Media.updateOne({ incidentId: i._id, n: b.n }, { $setOnInsert: { tenantId: i.tenantId, incidentId: i._id, n: b.n, kind: b.kind, mime: b.mime, data } }, { upsert: true })
  if (!i.media.some((m) => m.n === b.n)) {
    i.media.push({ n: b.n, kind: b.kind, mime: b.mime, size: data.length, durationSec: b.durationSec })
    await i.save()
  }
  return i.toObject()
}

/* ───────────── Agency side (kit A7, client view) ───────────── */

export const incidentsRouter = Router()
incidentsRouter.use(authenticate, requirePermission('incidents.view'))

incidentsRouter.get('/', asyncHandler(async (req, res) => {
  const siteId = typeof req.query.siteId === 'string' && req.query.siteId ? req.query.siteId : null
  if (siteId) assertSiteAccess(req, siteId)
  const scope = siteScope(req)
  const days = Math.min(365, Math.max(1, Number(req.query.days) || 30))
  const since = new Date(Date.now() - days * 86_400_000)
  // Open work is always listed, however old; finished ones only within the period.
  const list = await Incident.find({
    ...(siteId ? { siteId } : scope ? { siteId: { $in: scope } } : {}),
    $or: [{ status: { $in: ['open', 'acknowledged', 'investigating'] } }, { at: { $gte: since } }],
  }, { history: 0 }).sort({ at: -1 }).limit(500).lean()
  res.json({ ok: true, incidents: list.map((i) => incidentView(i)) })
}))

incidentsRouter.get('/:id', asyncHandler(async (req, res) => {
  const i = await Incident.findById(req.params.id).lean()
  if (!i) throw AppError.notFound('Incident')
  assertSiteAccess(req, id(i.siteId))
  res.json({ ok: true, incident: incidentView(i, { history: true }) })
}))

incidentsRouter.get('/:id/media/:n', asyncHandler(async (req, res) => {
  const i = await Incident.findById(req.params.id, { siteId: 1 }).lean()
  if (!i) throw AppError.notFound('Incident')
  assertSiteAccess(req, id(i.siteId))
  const m = await Media.findOne({ incidentId: i._id, n: Number(req.params.n) }).lean()
  if (!m) throw AppError.notFound('File')
  res.setHeader('Content-Type', m.mime)
  res.setHeader('Cache-Control', 'private, max-age=86400')
  res.send(Buffer.from(m.data.buffer ?? m.data))
}))

const updateBody = z.object({
  status: z.enum(['open', 'acknowledged', 'investigating', 'resolved', 'closed']).optional(),
  severity: z.enum(SEVERITIES).optional(),
  assignedTo: objectId.nullable().optional(),
  action: z.string().trim().max(1000).optional(),
  note: z.string().trim().max(500).optional(),
}).strict().refine((b) => Object.keys(b).length > 0, 'Nothing to change')

/** Lifecycle + handling; every change is appended to the history with who and when (E5). */
incidentsRouter.patch('/:id', requirePermission('incidents.manage'), validateBody(updateBody), asyncHandler(async (req, res) => {
  const me = req.user!
  const b = req.body as z.infer<typeof updateBody>
  const i = await Incident.findById(req.params.id)
  if (!i) throw AppError.notFound('Incident')
  assertSiteAccess(req, id(i.siteId))
  const now = new Date()
  const by = { at: now, byId: me.id, byName: me.name }
  const hadAction = Boolean(i.action)
  if (b.action !== undefined && b.action !== (i.action ?? '')) { i.action = b.action; i.history.push({ kind: 'action', ...by, note: b.action }) }
  if (b.status && b.status !== i.status) {
    if (!canMove(i.status as never, b.status)) throw AppError.conflict(`Cannot move from ${i.status} to ${b.status}`, 'BAD_TRANSITION')
    if ((b.status === 'resolved' || b.status === 'closed') && !hadAction && !b.action && !b.note) throw AppError.badRequest('Write what was done before resolving', 'ACTION_REQUIRED')
    i.status = b.status
    i.history.push({ kind: 'status', status: b.status, ...by, note: b.note })
    if (b.status !== 'open') await Alert.updateMany({ incidentId: i._id, ackAt: { $exists: false } }, { ackAt: now, ackBy: me.id, ackByName: me.name })
  } else if (b.note) i.history.push({ kind: 'note', ...by, note: b.note })
  if (b.severity && b.severity !== i.severity) { i.history.push({ kind: 'severity', ...by, note: `${i.severity} → ${b.severity}` }); i.severity = b.severity }
  if (b.assignedTo !== undefined && id(i.assignedTo ?? '') !== (b.assignedTo ?? '')) {
    const u = b.assignedTo ? await User.findOne({ _id: b.assignedTo, role: { $in: ['agency_admin', 'supervisor'] }, status: 'active' }, { name: 1 }).lean() : null
    if (b.assignedTo && !u) throw AppError.badRequest('Assign to a supervisor or admin', 'BAD_ASSIGNEE')
    i.assignedTo = (u?._id ?? undefined) as never
    i.assignedName = u?.name ?? undefined
    i.history.push({ kind: 'assigned', ...by, note: u ? `to ${u.name}` : 'unassigned' })
  }
  await i.save()
  await audit(req, { tenantId: me.tenantId, action: 'incident.updated', targetType: 'incident', targetId: id(i._id), meta: { fields: Object.keys(b) } })
  res.json({ ok: true, incident: incidentView(i.toObject(), { history: true }) })
}))
