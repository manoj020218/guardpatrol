import { faceCheckResult } from './review.routes'
import { reviewSite } from '../utils/reviewMode'
import { clientClock } from '../utils/clientClock'
import { Router } from 'express'
import { z } from 'zod'
import { FACE_DIM, addDays, averageTemplate, localDate } from '@jgp/shared'
import { Correction } from '../models/Correction'
import { correctionView } from '../services/correction.service'
import { Attendance } from '../models/Attendance'
import { FaceTemplate } from '../models/FaceTemplate'
import { Site } from '../models/Site'
import { Tenant, settingsOf } from '../models/Tenant'
import { User } from '../models/User'
import { runUnscoped } from '../db/tenantContext'
import { Shift } from '../models/Shift'
import { authenticate, requirePermission } from '../middleware/auth'
import { requireBoundDevice } from '../middleware/device'
import { validateBody } from '../middleware/validate'
import { audit } from '../services/audit.service'
import { attendanceView, dutyPunch } from '../services/duty.service'
import { guardRounds, scanCheckpoint } from '../services/patrol.service'
import { addIncidentMedia, incidentBody, incidentView, mediaBody, reportIncident } from './incidents.routes'
import { Incident } from '../models/Incident'
import { handoverBody, handoverPrep, handoverSeen, handoverView, ownSos, raiseSos, saveHandover, sosBody, sosLocation, sosSafe, sosView } from './sos.routes'
import { Handover } from '../models/Sos'
import { newDutyWatch } from './dutyWatch.routes'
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
  const [tenant, sites, face, open, self, sups] = await Promise.all([
    Tenant.findById(me.tenantId, { name: 1, settings: 1, defaultEmergency: 1, branding: 1 }).lean(),
    Site.find({ _id: { $in: me.siteIds }, status: 'active' }).lean(),
    FaceTemplate.findOne({ userId: me.id }, { state: 1, rejectReason: 1 }).lean(),
    Attendance.findOne({ guardId: me.id, status: 'on_duty' }).lean(),
    User.findById(me.id, { empId: 1, phone: 1, shiftId: 1, postingNotice: 1 }).lean(),
    // For the guard's own WhatsApp / call button on the SOS screen (works with our server down).
    User.find({ role: 'supervisor', status: 'active', siteIds: { $in: me.siteIds }, phone: { $type: 'string' } }, { name: 1, phone: 1, siteIds: 1 }).limit(20).lean(),
  ])
  if (!tenant) throw AppError.notFound('Agency')
  const notice = await postingNotice(self, sites.map((s) => s.name))
  res.json({
    ok: true,
    me: { id: me.id, name: me.name, empId: self?.empId ?? null, phone: self?.phone ?? null },
    notice,
    agency: { name: tenant.name, ...(({ keepFacePhotos: _k, ...rest }) => rest)(settingsOf(tenant)) },
    sites: sites.map((s) => reviewSite(s, me.reviewMode)).map((s) => ({ id: String(s._id), name: s.name, lat: s.lat, lng: s.lng, radiusM: s.radiusM, minAccuracyM: s.minAccuracyM, timezone: s.timezone, sos: sosNumbers(s, tenant.defaultEmergency), supervisors: sups.filter((u) => (u.siteIds ?? []).map(String).includes(String(s._id))).slice(0, 2).map((u) => ({ name: u.name, phone: u.phone })) })),
    face: { state: face?.state ?? 'none', rejectReason: face?.rejectReason ?? null },
    duty: open ? attendanceView(open) : null,
    serverTime: new Date().toISOString(),
  })
}))

type NoticeSrc = { shiftId?: unknown; postingNotice?: { at?: Date | null; sitesChanged?: boolean | null; fromSiteIds?: unknown[]; shiftChanged?: boolean | null; fromShiftId?: unknown; seenAt?: Date | null } | null } | null
/** Site / shift change the guard has not confirmed yet → shown on the phone with sound. */
async function postingNotice(self: NoticeSrc, siteNames: string[]) {
  const n = self?.postingNotice
  if (!n?.at || n.seenAt) return null
  const shiftName = async (id: unknown) => {
    const sh = id ? await Shift.findById(id, { name: 1 }).lean() : await Shift.findOne({ isDefault: true }, { name: 1 }).lean()
    return sh?.name ?? null
  }
  const from = n.sitesChanged && n.fromSiteIds?.length ? (await Site.find({ _id: { $in: n.fromSiteIds } }, { name: 1 }).lean()).map((s) => s.name) : []
  return {
    at: n.at.toISOString(),
    sites: n.sitesChanged ? { from, to: siteNames } : null,
    shift: n.shiftChanged ? { from: await shiftName(n.fromShiftId), to: await shiftName(self?.shiftId) } : null,
  }
}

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
    // Play review account: nobody is there to approve, so its face is approved at once.
    { $set: { state: me.reviewMode ? 'approved' : 'pending', ...(me.reviewMode ? { decidedAt: new Date() } : {}), enc: sealTemplate(template), liveness: b.liveness, captures: b.captures.length, thumbs: b.thumbs ?? [], enrolledBy: me.id, enrolledByName: me.name, enrolledAt: new Date() }, $unset: { decidedBy: 1, ...(me.reviewMode ? {} : { decidedAt: 1 }), rejectReason: 1 }, $inc: { version: 1 } },
    { upsert: true, setDefaultsOnInsert: true },
  )
  await audit(req, { tenantId: me.tenantId, action: 'face.enrolled', targetType: 'user', targetId: me.id, meta: { captures: b.captures.length, liveness: b.liveness } })
  res.status(201).json({ ok: true, face: { state: me.reviewMode ? 'approved' : 'pending' } })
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
  elapsed: z.number().int().min(0).optional(),
})

mobileRouter.post('/duty/checkin', validateBody(punchBody), asyncHandler(async (req, res) => {
  const r = await dutyPunch(req, 'in', req.body, clientClock(req))
  res.status(r.duplicate ? 200 : 201).json({ ok: true, duplicate: r.duplicate, attendance: attendanceView(r.attendance) })
}))

mobileRouter.post('/duty/checkout', validateBody(punchBody.omit({ siteId: true })), asyncHandler(async (req, res) => {
  const r = await dutyPunch(req, 'out', req.body, clientClock(req))
  res.json({ ok: true, duplicate: r.duplicate, attendance: attendanceView(r.attendance) })
}))

/** My duty list for a month (YYYY-MM, default this month). */
mobileRouter.get('/duty/history', asyncHandler(async (req, res) => {
  const month = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month) ? req.query.month : new Date().toISOString().slice(0, 7)
  const list = await Attendance.find({ guardId: req.user!.id, shiftDate: { $regex: `^${month}` } }).sort({ shiftDate: -1, 'in.at': -1 }).limit(100).lean()
  res.json({ ok: true, month, duties: list.map(attendanceView) })
}))

const guardCorrectionBody = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  kind: z.enum(['times', 'leave']),
  inTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  outTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  reason: z.string().trim().min(3).max(300),
}).strict().refine((b) => b.kind === 'leave' || b.inTime || b.outTime, { message: 'Give a check-in or check-out time', path: ['inTime'] })

/** Guard asks for a correction of one of their own days (last 31 days); a supervisor decides. */
mobileRouter.post('/corrections', validateBody(guardCorrectionBody), asyncHandler(async (req, res) => {
  const b = req.body as z.infer<typeof guardCorrectionBody>
  const me = req.user!
  const today = localDate(new Date())
  if (b.date > today || b.date < addDays(today, -31)) throw AppError.badRequest('Choose a day from the last month', 'DATE_RANGE')
  if ((await Correction.countDocuments({ guardId: me.id, date: b.date, status: 'pending' })) > 0) throw AppError.conflict('A request for this day is already waiting', 'ALREADY_PENDING')
  const duty = await Attendance.findOne({ guardId: me.id, shiftDate: b.date }, { siteId: 1 }).lean()
  const self = await User.findById(me.id, { siteIds: 1 }).lean()
  const siteId = duty?.siteId ?? self?.siteIds?.[0]
  if (!siteId) throw AppError.conflict('No site assigned', 'NO_SITE')
  const c = await Correction.create({ ...b, guardId: me.id, guardName: me.name, siteId, requestedBy: me.id, requestedByName: me.name, requestedRole: 'guard' })
  await audit(req, { tenantId: me.tenantId, action: 'correction.requested', targetType: 'correction', targetId: String(c._id), meta: { date: b.date, kind: b.kind, by: 'guard' } })
  res.status(201).json({ ok: true, correction: correctionView(c.toObject()) })
}))

/** The guard's own requests (newest first). */
mobileRouter.get('/corrections', asyncHandler(async (req, res) => {
  const list = await Correction.find({ guardId: req.user!.id }).sort({ createdAt: -1 }).limit(30).lean()
  res.json({ ok: true, corrections: list.map(correctionView) })
}))

/* ───────────── Patrol (M3) ───────────── */

/** Rounds of the guard's duty site: open now, next ones, finished today. No QR tokens leave the server. */
mobileRouter.get('/patrol', asyncHandler(async (req, res) => {
  const duty = await Attendance.findOne({ guardId: req.user!.id, status: 'on_duty' }, { siteId: 1 }).lean()
  if (!duty) return res.json({ ok: true, onDuty: false, rounds: [], serverTime: new Date().toISOString() })
  return res.json({ ok: true, onDuty: true, siteId: String(duty.siteId), rounds: await guardRounds(String(duty.siteId)), serverTime: new Date().toISOString() })
}))

const scanBody = z.object({
  clientId: z.string().min(8).max(64),
  token: z.string().min(1).max(300),
  at: z.coerce.date(),
  gps: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), acc: z.number().min(0).max(100_000), mock: z.boolean().optional() }).strict(),
  saveForReview: z.boolean().optional(),
  elapsed: z.number().int().min(0).optional(),
  note: z.string().trim().max(300).optional(),
}).strict()

mobileRouter.post('/scans', validateBody(scanBody), asyncHandler(async (req, res) => {
  const r = await scanCheckpoint(req, req.body, clientClock(req))
  res.status(r.result === 'ok' || r.result === 'review' ? 201 : 200).json({ ok: true, ...r })
}))

/** Random face check answer (kit 9): score from the on-phone face match, or cancelled. */
mobileRouter.post('/scans/:clientId/face', validateBody(z.object({ score: z.number().min(0).max(100).optional(), cancelled: z.boolean().optional() }).strict()), asyncHandler(async (req, res) => {
  res.json({ ok: true, state: await faceCheckResult(req, String(req.params.clientId).slice(0, 64), req.body) })
}))

/* ───────────── Incidents (M5, kit 10 / 11) ───────────── */

mobileRouter.post('/incidents', validateBody(incidentBody), asyncHandler(async (req, res) => {
  const i = await reportIncident(req, req.body)
  res.status(201).json({ ok: true, incident: incidentView(i) })
}))

mobileRouter.post('/incidents/:id/media', validateBody(mediaBody), asyncHandler(async (req, res) => {
  const i = await addIncidentMedia(req, String(req.params.id), req.body)
  res.status(201).json({ ok: true, incident: incidentView(i) })
}))

const objectIdParam = (req: import('express').Request, _res: import('express').Response, next: import('express').NextFunction) =>
  next(/^[a-f\d]{24}$/i.test(String(req.params.id)) ? undefined : AppError.notFound('Item'))

/* SOS fast path (E1/E2): never gated by face, duty or subscription. */
mobileRouter.post('/sos', validateBody(sosBody), asyncHandler(async (req, res) => {
  res.status(201).json({ ok: true, sos: sosView(await raiseSos(req, req.body)) })
}))
mobileRouter.get('/sos/:id', objectIdParam, asyncHandler(async (req, res) => {
  res.json({ ok: true, sos: sosView((await ownSos(req, String(req.params.id))).toObject()) })
}))
mobileRouter.post('/sos/:id/location', objectIdParam, validateBody(z.object({ gps: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), acc: z.number().min(0).max(100_000), mock: z.boolean().optional() }) }).strict()), asyncHandler(async (req, res) => {
  res.json({ ok: true, sos: sosView(await sosLocation(req, String(req.params.id), req.body.gps)) })
}))
mobileRouter.post('/sos/:id/safe', objectIdParam, asyncHandler(async (req, res) => {
  res.json({ ok: true, sos: sosView(await sosSafe(req, String(req.params.id))) })
}))

/* Wake-up alarm + phone-off watch: the phone's background service gets its own key while on duty. */
/** Guard tapped "OK" on the site / shift change card. `at` = the notice they saw (a newer change stays unseen). */
mobileRouter.post('/notice/seen', validateBody(z.object({ at: z.string().datetime() }).strict()), asyncHandler(async (req, res) => {
  const at = new Date((req.body as { at: string }).at)
  const r = await User.updateOne({ _id: req.user!.id, 'postingNotice.at': at, 'postingNotice.seenAt': null }, { $set: { 'postingNotice.seenAt': new Date() } })
  if (r.modifiedCount) await audit(req, { tenantId: req.user!.tenantId, action: 'user.posting_seen', targetType: 'user', targetId: req.user!.id })
  res.json({ ok: true })
}))

/** Firebase push token of this phone (site / shift change alert with the app closed). One phone → one guard. */
mobileRouter.post('/push-token', validateBody(z.object({ token: z.string().min(20).max(4096) }).strict()), asyncHandler(async (req, res) => {
  const token = (req.body as { token: string }).token
  await runUnscoped(() => User.updateMany({ 'push.token': token, _id: { $ne: req.user!.id } }, { $unset: { push: 1 } }))
  await User.updateOne({ _id: req.user!.id }, { $set: { push: { token, at: new Date() } } })
  res.json({ ok: true })
}))

mobileRouter.post('/duty/watch', asyncHandler(async (req, res) => {
  res.status(201).json({ ok: true, token: await newDutyWatch(req, req.headers['x-device-uid'] as string | undefined) })
}))

/* Duty handover (kit 14). */
mobileRouter.get('/handover', asyncHandler(async (req, res) => {
  res.json({ ok: true, ...(await handoverPrep(req)) })
}))
mobileRouter.post('/handover', validateBody(handoverBody), asyncHandler(async (req, res) => {
  res.status(201).json({ ok: true, handover: handoverView(await saveHandover(req, req.body)) })
}))
mobileRouter.post('/handover/:id/seen', objectIdParam, asyncHandler(async (req, res) => {
  res.json({ ok: true, handover: handoverView(await handoverSeen(req, String(req.params.id))) })
}))
void Handover

mobileRouter.get('/incidents', asyncHandler(async (req, res) => {
  const list = await Incident.find({ guardId: req.user!.id }, { history: 0 }).sort({ at: -1 }).limit(20).lean()
  res.json({ ok: true, incidents: list.map((i) => incidentView(i)) })
}))
