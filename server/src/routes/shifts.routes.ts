import { Router } from 'express'
import { z } from 'zod'
import { shiftError } from '@jgp/shared'
import { Holiday } from '../models/Holiday'
import { Shift } from '../models/Shift'
import { User } from '../models/User'
import { authenticate, requirePermission } from '../middleware/auth'
import { requireWritableSubscription } from '../middleware/subscriptionGate'
import { validateBody } from '../middleware/validate'
import { audit } from '../services/audit.service'
import { loadShifts, shiftView } from '../services/month.service'
import { asyncHandler } from '../utils/asyncHandler'
import { AppError } from '../utils/AppError'

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24 h)')
const shiftBody = z.object({
  name: z.string().trim().min(1).max(60),
  start: hhmm,
  end: hhmm,
  breakMin: z.number().int().min(0).max(240).default(0),
  weeklyOff: z.array(z.number().int().min(0).max(6)).max(7).default([]),
  isDefault: z.boolean().optional(),
}).strict()

/** Shifts: anyone who sees attendance can read; guard managers (agency admin) edit. */
export const shiftsRouter = Router()
shiftsRouter.use(authenticate)

shiftsRouter.get('/', requirePermission('attendance.view'), asyncHandler(async (_req, res) => {
  const shifts = await loadShifts()
  const counts = await User.aggregate<{ _id: unknown; n: number }>([{ $match: { role: 'guard', status: 'active' } }, { $group: { _id: '$shiftId', n: { $sum: 1 } } }])
  const byId = new Map(counts.map((c) => [String(c._id ?? ''), c.n]))
  const def = shifts.find((s) => s.isDefault)
  res.json({ ok: true, shifts: shifts.map((s) => ({ ...s, guards: (byId.get(s.id) ?? 0) + (s.id === def?.id ? byId.get('') ?? 0 : 0) })) })
}))

async function setOnlyDefault(id: string) {
  await Shift.updateMany({ _id: { $ne: id }, isDefault: true }, { $set: { isDefault: false } })
}

shiftsRouter.post('/', requirePermission('guards.manage'), requireWritableSubscription, validateBody(shiftBody), asyncHandler(async (req, res) => {
  const b = req.body as z.infer<typeof shiftBody>
  const err = shiftError(b); if (err) throw AppError.badRequest(err, 'INVALID_SHIFT')
  if ((await Shift.countDocuments({})) >= 50) throw AppError.limit('At most 50 shifts per agency')
  await loadShifts() // make sure the default exists first
  const s = await Shift.create({ ...b, isDefault: Boolean(b.isDefault) })
  if (b.isDefault) await setOnlyDefault(String(s._id))
  await audit(req, { tenantId: req.user!.tenantId, action: 'shift.created', targetType: 'shift', targetId: String(s._id) })
  res.status(201).json({ ok: true, shift: shiftView(s.toObject()) })
}))

shiftsRouter.patch('/:id', requirePermission('guards.manage'), requireWritableSubscription, validateBody(shiftBody.partial()), asyncHandler(async (req, res) => {
  const b = req.body as Partial<z.infer<typeof shiftBody>>
  const s = await Shift.findById(req.params.id)
  if (!s) throw AppError.notFound('Shift')
  if (b.isDefault === false && s.isDefault) throw AppError.badRequest('Make another shift the default instead', 'DEFAULT_REQUIRED')
  s.set(b)
  const err = shiftError({ name: s.name, start: s.start, end: s.end, breakMin: s.breakMin ?? 0, weeklyOff: s.weeklyOff }); if (err) throw AppError.badRequest(err, 'INVALID_SHIFT')
  await s.save()
  if (b.isDefault) await setOnlyDefault(String(s._id))
  await audit(req, { tenantId: req.user!.tenantId, action: 'shift.updated', targetType: 'shift', targetId: String(s._id), meta: { fields: Object.keys(b) } })
  res.json({ ok: true, shift: shiftView(s.toObject()) })
}))

/** Guards on a deleted shift fall back to the default shift. */
shiftsRouter.delete('/:id', requirePermission('guards.manage'), requireWritableSubscription, asyncHandler(async (req, res) => {
  const s = await Shift.findById(req.params.id)
  if (!s) throw AppError.notFound('Shift')
  if (s.isDefault) throw AppError.badRequest('The default shift cannot be deleted', 'DEFAULT_REQUIRED')
  await User.updateMany({ shiftId: s._id }, { $unset: { shiftId: 1 } })
  await s.deleteOne()
  await audit(req, { tenantId: req.user!.tenantId, action: 'shift.deleted', targetType: 'shift', targetId: String(s._id), meta: { name: s.name } })
  res.json({ ok: true })
}))

const holidayBody = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), name: z.string().trim().min(1).max(60) }).strict()

export const holidaysRouter = Router()
holidaysRouter.use(authenticate)
holidaysRouter.get('/', requirePermission('attendance.view'), asyncHandler(async (req, res) => {
  const year = typeof req.query.year === 'string' && /^\d{4}$/.test(req.query.year) ? req.query.year : String(new Date().getFullYear())
  const list = await Holiday.find({ date: { $gte: `${year}-01-01`, $lte: `${year}-12-31` } }).sort({ date: 1 }).lean()
  res.json({ ok: true, year, holidays: list.map((h) => ({ id: String(h._id), date: h.date, name: h.name })) })
}))
holidaysRouter.post('/', requirePermission('guards.manage'), requireWritableSubscription, validateBody(holidayBody), asyncHandler(async (req, res) => {
  const b = req.body as z.infer<typeof holidayBody>
  const h = await Holiday.findOneAndUpdate({ date: b.date }, { $set: { name: b.name }, $setOnInsert: { date: b.date } }, { upsert: true, new: true }).lean()
  await audit(req, { tenantId: req.user!.tenantId, action: 'holiday.saved', meta: b })
  res.status(201).json({ ok: true, holiday: { id: String(h!._id), date: h!.date, name: h!.name } })
}))
holidaysRouter.delete('/:id', requirePermission('guards.manage'), requireWritableSubscription, asyncHandler(async (req, res) => {
  const h = await Holiday.findByIdAndDelete(req.params.id).lean()
  if (!h) throw AppError.notFound('Holiday')
  await audit(req, { tenantId: req.user!.tenantId, action: 'holiday.deleted', meta: { date: h.date } })
  res.json({ ok: true })
}))
