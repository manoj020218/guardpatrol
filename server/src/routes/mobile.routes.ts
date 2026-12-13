import { Router } from 'express'
import { z } from 'zod'
import { FACE_DIM, averageTemplate } from '@jgp/shared'
import { Attendance } from '../models/Attendance'
import { FaceTemplate } from '../models/FaceTemplate'
import { Site } from '../models/Site'
import { Tenant, settingsOf } from '../models/Tenant'
import { User } from '../models/User'
import { authenticate, requirePermission } from '../middleware/auth'
import { requireBoundDevice } from '../middleware/device'
import { validateBody } from '../middleware/validate'
import { audit } from '../services/audit.service'
import { attendanceView, dutyPunch } from '../services/duty.service'
import { openTemplate, sealTemplate } from '../services/faceCrypto'
import { asyncHandler } from '../utils/asyncHandler'
import { AppError } from '../utils/AppError'
import { objectId } from '../utils/zod'

/**
 * Guard phone API. Never subscription-gated: duty, face and (later) SOS keep working when a plan ends.
 * Every call needs the guard's bound phone.
 */
export const mobileRouter = Router()
mobileRouter.use(authenticate, requirePermission('duty.perform'), requireBoundDevice)

const sosNumbers = (site: { emergency?: { label: string; number: string; onSos: boolean }[] } | null, defaults: { label: string; number: string; onSos: boolean }[]) =>
  (site?.emergency?.length ? site.emergency : defaults).filter((e) => e.onSos).map(({ label, number }) => ({ label, number }))

/** Everything the phone needs to work offline for a shift. */
mobileRouter.get('/bootstrap', asyncHandler(async (req, res) => {
  const me = req.user!
  const [tenant, sites, face, open, self] = await Promise.all([
    Tenant.findById(me.tenantId, { name: 1, settings: 1, defaultEmergency: 1, branding: 1 }).lean(),
    Site.find({ _id: { $in: me.siteIds }, status: 'active' }).lean(),
    FaceTemplate.findOne({ userId: me.id }, { state: 1, rejectReason: 1 }).lean(),
    Attendance.findOne({ guardId: me.id, status: 'on_duty' }).lean(),
    User.findById(me.id, { empId: 1, phone: 1 }).lean(),
  ])
  if (!tenant) throw AppError.notFound('Agency')
  res.json({
    ok: true,
    me: { id: me.id, name: me.name, empId: self?.empId ?? null, phone: self?.phone ?? null },
    agency: { name: tenant.name, ...(({ keepFacePhotos: _k, ...rest }) => rest)(settingsOf(tenant)) },
    sites: sites.map((s) => ({ id: String(s._id), name: s.name, lat: s.lat, lng: s.lng, radiusM: s.radiusM, minAccuracyM: s.minAccuracyM, timezone: s.timezone, sos: sosNumbers(s, tenant.defaultEmergency) })),
    face: { state: face?.state ?? 'none', rejectReason: face?.rejectReason ?? null },
    duty: open ? attendanceView(open) : null,
    serverTime: new Date().toISOString(),
  })
}))

const embedding = z.array(z.number().finite().min(-1.0001).max(1.0001)).length(FACE_DIM)
const enrolBody = z.object({
  captures: z.array(embedding).min(1).max(3),
  liveness: z.enum(['blink', 'turn']),
  /** Small JPEGs (front/left/right) for the admin's approval; dropped after the decision unless the agency keeps photos. */
  thumbs: z.array(z.string().regex(/^[A-Za-z0-9+/=]+$/).max(80_000)).max(3).optional(),
})

/** Guard enrols on own phone. Replaces any earlier enrolment and waits for admin approval. */
mobileRouter.post('/face/enrol', validateBody(enrolBody), asyncHandler(async (req, res) => {
  const me = req.user!
  const b = req.body as z.infer<typeof enrolBody>
  const template = averageTemplate(b.captures)
  await FaceTemplate.findOneAndUpdate(
    { userId: me.id },
    { $set: { state: 'pending', enc: sealTemplate(template), liveness: b.liveness, captures: b.captures.length, thumbs: b.thumbs ?? [], enrolledBy: me.id, enrolledByName: me.name, enrolledAt: new Date() }, $unset: { decidedBy: 1, decidedAt: 1, rejectReason: 1 }, $inc: { version: 1 } },
    { upsert: true, setDefaultsOnInsert: true },
  )
  await audit(req, { tenantId: me.tenantId, action: 'face.enrolled', targetType: 'user', targetId: me.id, meta: { captures: b.captures.length, liveness: b.liveness } })
  res.status(201).json({ ok: true, face: { state: 'pending' } })
}))

/** Approved template for on-phone matching. Only to the guard's own bound phone (D4). */
mobileRouter.get('/face/template', asyncHandler(async (req, res) => {
  const f = await FaceTemplate.findOne({ userId: req.user!.id }).select('+enc').lean()
  if (!f || f.state !== 'approved' || !f.enc) throw AppError.conflict('Face not approved yet', 'FACE_NOT_APPROVED')
  res.set('Cache-Control', 'no-store')
  res.json({ ok: true, version: f.version, embedding: openTemplate(f.enc as never) })
}))

const punchBody = z.object({
  clientEventId: z.string().uuid(),
  at: z.coerce.date(),
  siteId: objectId.optional(),
  gps: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), acc: z.number().min(0).max(10_000), mock: z.boolean().optional() }),
  faceScore: z.number().min(0).max(100),
  note: z.string().trim().max(300).optional(),
})

mobileRouter.post('/duty/checkin', validateBody(punchBody), asyncHandler(async (req, res) => {
  const r = await dutyPunch(req, 'in', req.body)
  res.status(r.duplicate ? 200 : 201).json({ ok: true, duplicate: r.duplicate, attendance: attendanceView(r.attendance) })
}))

mobileRouter.post('/duty/checkout', validateBody(punchBody.omit({ siteId: true })), asyncHandler(async (req, res) => {
  const r = await dutyPunch(req, 'out', req.body)
  res.json({ ok: true, duplicate: r.duplicate, attendance: attendanceView(r.attendance) })
}))

/** My duty list for a month (YYYY-MM, default this month). */
mobileRouter.get('/duty/history', asyncHandler(async (req, res) => {
  const month = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month) ? req.query.month : new Date().toISOString().slice(0, 7)
  const list = await Attendance.find({ guardId: req.user!.id, shiftDate: { $regex: `^${month}` } }).sort({ shiftDate: -1, 'in.at': -1 }).limit(100).lean()
  res.json({ ok: true, month, duties: list.map(attendanceView) })
}))
