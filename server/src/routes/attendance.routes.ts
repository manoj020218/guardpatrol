import { Router } from 'express'
import { z } from 'zod'
import { randomUUID } from 'node:crypto'
import { localDate } from '@jgp/shared'
import { Attendance } from '../models/Attendance'
import { Site } from '../models/Site'
import { User } from '../models/User'
import { authenticate, requirePermission } from '../middleware/auth'
import { validateBody } from '../middleware/validate'
import { audit } from '../services/audit.service'
import { attendanceView } from '../services/duty.service'
import { assertSiteAccess, siteScope } from '../services/siteAccess'
import { asyncHandler } from '../utils/asyncHandler'
import { AppError } from '../utils/AppError'
import { objectId } from '../utils/zod'

/** Supervisors / admins. Not subscription-gated: duty records must keep flowing. */
export const attendanceRouter = Router()
attendanceRouter.use(authenticate)

/** Duties of one day (default today, IST), optionally one site. */
attendanceRouter.get('/', requirePermission('attendance.view'), asyncHandler(async (req, res) => {
  const date = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date) ? req.query.date : localDate(new Date())
  const filter: Record<string, unknown> = { shiftDate: date }
  const scope = siteScope(req)
  if (typeof req.query.siteId === 'string') { assertSiteAccess(req, req.query.siteId); filter.siteId = req.query.siteId }
  else if (scope) filter.siteId = { $in: scope }
  const list = await Attendance.find(filter).sort({ 'in.at': 1 }).limit(2000).lean()
  res.json({ ok: true, date, duties: list.map(attendanceView) })
}))

/** Guards of the caller's sites with their duty right now (supervisor roster + manual check-in). */
attendanceRouter.get('/roster', requirePermission('attendance.view'), asyncHandler(async (req, res) => {
  const scope = siteScope(req)
  const guards = await User.find({ role: 'guard', status: 'active', ...(scope ? { siteIds: { $in: scope } } : {}) }, { name: 1, empId: 1, phone: 1, siteIds: 1 }).sort({ name: 1 }).limit(2000).lean()
  const open = await Attendance.find({ status: 'on_duty', guardId: { $in: guards.map((g) => g._id) } }).lean()
  const byGuard = new Map(open.map((a) => [String(a.guardId), a]))
  res.json({ ok: true, guards: guards.map((g) => { const a = byGuard.get(String(g._id)); return { id: String(g._id), name: g.name, empId: g.empId ?? null, phone: g.phone ?? null, siteIds: (g.siteIds ?? []).map(String), duty: a ? attendanceView(a) : null } }) })
}))

const manualBody = z.object({
  guardId: objectId,
  kind: z.enum(['in', 'out']),
  siteId: objectId.optional(),
  reason: z.enum(['injury', 'poor_light', 'camera_fault', 'phone_lost', 'other']),
  note: z.string().trim().max(300).optional(),
})

/** Supervisor fallback (spec C4). Recorded as "Manual — supervisor", never as face-verified. */
attendanceRouter.post('/manual', requirePermission('attendance.manage'), validateBody(manualBody), asyncHandler(async (req, res) => {
  const b = req.body as z.infer<typeof manualBody>
  const me = req.user!
  if (b.reason === 'other' && !b.note) throw AppError.badRequest('Write the reason', 'NOTE_REQUIRED')
  const guard = await User.findById(b.guardId).lean()
  if (!guard || guard.role !== 'guard') throw AppError.notFound('Guard')
  const now = new Date()
  const punch = { at: now, receivedAt: now, clientEventId: randomUUID(), method: 'manual' as const, offline: false, flags: [], manualBy: me.id, manualByName: me.name, manualReason: b.reason, note: b.note }
  const open = await Attendance.findOne({ guardId: b.guardId, status: 'on_duty' })
  if (b.kind === 'in') {
    if (open) throw AppError.conflict('Guard is already on duty', 'ALREADY_ON_DUTY')
    const siteId = b.siteId ?? String(guard.siteIds[0] ?? '')
    if (!siteId || !guard.siteIds.map(String).includes(siteId)) throw AppError.conflict('Guard has no site assigned', 'NO_SITE')
    assertSiteAccess(req, siteId)
    const site = await Site.findById(siteId, { timezone: 1 }).lean()
    if (!site) throw AppError.notFound('Site')
    const a = await Attendance.create({ guardId: guard._id, guardName: guard.name, siteId, shiftDate: localDate(now, site.timezone), in: punch })
    await audit(req, { tenantId: me.tenantId, action: 'duty.manual_checkin', targetType: 'attendance', targetId: String(a._id), meta: { guardId: b.guardId, reason: b.reason } })
    return res.status(201).json({ ok: true, attendance: attendanceView(a.toObject()) })
  }
  if (!open) throw AppError.conflict('Guard is not on duty', 'NOT_ON_DUTY')
  assertSiteAccess(req, String(open.siteId))
  open.out = punch as never
  open.status = 'completed'
  open.workedMin = Math.max(0, Math.round((now.getTime() - open.in.at.getTime()) / 60_000))
  await open.save()
  await audit(req, { tenantId: me.tenantId, action: 'duty.manual_checkout', targetType: 'attendance', targetId: String(open._id), meta: { guardId: b.guardId, reason: b.reason } })
  return res.json({ ok: true, attendance: attendanceView(open.toObject()) })
}))
