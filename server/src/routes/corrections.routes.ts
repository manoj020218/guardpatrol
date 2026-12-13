import { Router } from 'express'
import { z } from 'zod'
import { Correction } from '../models/Correction'
import { User } from '../models/User'
import { authenticate, requirePermission } from '../middleware/auth'
import { validateBody } from '../middleware/validate'
import { audit } from '../services/audit.service'
import { correctionView, decideCorrection } from '../services/correction.service'
import { assertSiteAccess, siteScope } from '../services/siteAccess'
import { asyncHandler } from '../utils/asyncHandler'
import { AppError } from '../utils/AppError'
import { objectId } from '../utils/zod'

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24 h)')
export const correctionBody = z.object({
  guardId: objectId,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  kind: z.enum(['times', 'leave']),
  inTime: hhmm.optional(),
  outTime: hhmm.optional(),
  reason: z.string().trim().min(3).max(300),
  siteId: objectId.optional(),
}).strict().refine((b) => b.kind === 'leave' || b.inTime || b.outTime, { message: 'Give a check-in or check-out time', path: ['inTime'] })

/** Attendance corrections (kit A6). Not subscription-gated: payroll must stay right. */
export const correctionsRouter = Router()
correctionsRouter.use(authenticate)

correctionsRouter.get('/', requirePermission('attendance.view'), asyncHandler(async (req, res) => {
  const status = ['pending', 'approved', 'rejected'].includes(String(req.query.status)) ? String(req.query.status) : 'pending'
  const scope = siteScope(req)
  const list = await Correction.find({ status, ...(scope ? { siteId: { $in: scope } } : {}) }).sort({ createdAt: status === 'pending' ? 1 : -1 }).limit(500).lean()
  res.json({ ok: true, corrections: list.map(correctionView) })
}))

/** Raised by a supervisor / admin. An agency admin's own correction applies at once. */
correctionsRouter.post('/', requirePermission('attendance.manage'), validateBody(correctionBody), asyncHandler(async (req, res) => {
  const b = req.body as z.infer<typeof correctionBody>
  const me = req.user!
  const guard = await User.findById(b.guardId, { name: 1, role: 1, siteIds: 1 }).lean()
  if (!guard || guard.role !== 'guard') throw AppError.notFound('Guard')
  const siteId = b.siteId ?? String(guard.siteIds?.[0] ?? '')
  if (!siteId) throw AppError.conflict('Guard has no site assigned', 'NO_SITE')
  assertSiteAccess(req, siteId)
  if ((await Correction.countDocuments({ guardId: b.guardId, date: b.date, status: 'pending' })) > 0) throw AppError.conflict('A request for this day is already waiting', 'ALREADY_PENDING')
  const c = await Correction.create({ ...b, siteId, guardName: guard.name, requestedBy: me.id, requestedByName: me.name, requestedRole: me.role })
  await audit(req, { tenantId: me.tenantId, action: 'correction.requested', targetType: 'correction', targetId: String(c._id), meta: { guardId: b.guardId, date: b.date, kind: b.kind } })
  if (me.role === 'agency_admin') await decideCorrection(req, c, 'approve', 'Entered by the admin')
  res.status(201).json({ ok: true, correction: correctionView(c.toObject()) })
}))

const decideBody = z.object({ decision: z.enum(['approve', 'reject']), note: z.string().trim().max(300).optional() }).strict()

correctionsRouter.post('/:id/decide', requirePermission('attendance.manage'), validateBody(decideBody), asyncHandler(async (req, res) => {
  const b = req.body as z.infer<typeof decideBody>
  const c = await Correction.findById(req.params.id)
  if (!c) throw AppError.notFound('Request')
  assertSiteAccess(req, String(c.siteId))
  await decideCorrection(req, c, b.decision, b.note)
  res.json({ ok: true, correction: correctionView(c.toObject()) })
}))
