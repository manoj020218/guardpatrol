import { Router } from 'express'
import { z } from 'zod'
import { Types } from 'mongoose'
import { User } from '../models/User'
import { Tenant, settingsOf } from '../models/Tenant'
import { Device } from '../models/Device'
import { FaceTemplate } from '../models/FaceTemplate'
import { Site } from '../models/Site'
import { authenticate, requirePermission } from '../middleware/auth'
import { requireWritableSubscription } from '../middleware/subscriptionGate'
import { validateBody } from '../middleware/validate'
import { hashSecret } from '../services/auth.service'
import { audit } from '../services/audit.service'
import { countUsage } from '../services/usage.service'
import { asyncHandler } from '../utils/asyncHandler'
import { AppError } from '../utils/AppError'
import { isPhone, normalizePhone } from '../utils/phone'

/** People of one agency. Agency admin only. Management route → subscription-gated. */
export const usersRouter = Router()
usersRouter.use(authenticate, requirePermission('users.manage'), requireWritableSubscription)

const objectId = z.string().refine((s) => Types.ObjectId.isValid(s), 'Invalid id')
const phoneField = z.string().trim().refine(isPhone, 'Enter a 10-digit Indian mobile number').transform(normalizePhone)

const createBody = z.discriminatedUnion('role', [
  z.object({ role: z.literal('guard'), name: z.string().trim().min(2).max(100), phone: phoneField, pin: z.string().regex(/^\d{4,6}$/, 'PIN must be 4–6 digits'), empId: z.string().trim().max(30).optional(), siteIds: z.array(objectId).max(50).default([]) }),
  z.object({ role: z.enum(['agency_admin', 'supervisor', 'client']), name: z.string().trim().min(2).max(100), email: z.string().trim().toLowerCase().email(), phone: phoneField.optional(), password: z.string().min(8).max(200), empId: z.string().trim().max(30).optional(), siteIds: z.array(objectId).max(200).default([]) }),
])

/** Assigned sites must be this agency's active sites. */
async function assertSites(siteIds: string[] | undefined): Promise<void> {
  if (!siteIds?.length) return
  const n = await Site.countDocuments({ _id: { $in: siteIds }, status: 'active' })
  if (n !== new Set(siteIds).size) throw AppError.badRequest('Choose sites from your own list', 'BAD_SITE')
}

async function assertLimit(tenantId: string, role: string): Promise<void> {
  if (role === 'client') return
  const t = await Tenant.findById(tenantId, { limits: 1 }).lean()
  if (!t) throw AppError.notFound('Agency')
  const usage = await countUsage(tenantId)
  if (role === 'guard' && usage.guards >= t.limits.guards) throw AppError.limit(`Your plan allows ${t.limits.guards} active guards. Disable a guard or upgrade the plan.`)
  if ((role === 'agency_admin' || role === 'supervisor') && usage.admins >= t.limits.admins) throw AppError.limit(`Your plan allows ${t.limits.admins} admins and supervisors.`)
}

const view = (u: { _id: unknown; role: string; name: string; email?: string | null; phone?: string | null; empId?: string | null; siteIds?: unknown[]; status: string; lastLoginAt?: Date | null }) => ({
  id: String(u._id), role: u.role, name: u.name, email: u.email ?? null, phone: u.phone ?? null, empId: u.empId ?? null, siteIds: (u.siteIds ?? []).map(String), status: u.status, lastLoginAt: u.lastLoginAt ?? null,
})

usersRouter.get('/', asyncHandler(async (req, res) => {
  const role = typeof req.query.role === 'string' ? req.query.role : undefined
  const users = await User.find(role ? { role } : {}).sort({ role: 1, name: 1 }).limit(2000).lean()
  const guardIds = users.filter((u) => u.role === 'guard').map((u) => u._id)
  const [faces, devices] = guardIds.length
    ? await Promise.all([
        FaceTemplate.find({ userId: { $in: guardIds } }, { userId: 1, state: 1, enrolledAt: 1, enrolledByName: 1, liveness: 1 }).lean(),
        Device.find({ userId: { $in: guardIds }, active: true }, { userId: 1, model: 1, boundAt: 1 }).lean(),
      ])
    : [[], []]
  const faceBy = new Map(faces.map((f) => [String(f.userId), f]))
  const devBy = new Map(devices.map((d) => [String(d.userId), d]))
  res.json({
    ok: true,
    users: users.map((u) => {
      if (u.role !== 'guard') return view(u)
      const f = faceBy.get(String(u._id))
      const d = devBy.get(String(u._id))
      return { ...view(u), face: f ? { state: f.state, enrolledAt: f.enrolledAt, enrolledByName: f.enrolledByName ?? null, liveness: f.liveness } : { state: 'none' }, device: d ? { model: d.model ?? null, boundAt: d.boundAt } : null }
    }),
  })
}))

/** Thumbnails of a pending enrolment, for the approval card. */
usersRouter.get('/:id/face', asyncHandler(async (req, res) => {
  const f = await FaceTemplate.findOne({ userId: req.params.id }).select('+thumbs').lean()
  if (!f) throw AppError.notFound('Face enrolment')
  res.set('Cache-Control', 'no-store')
  res.json({ ok: true, face: { state: f.state, liveness: f.liveness, captures: f.captures, enrolledAt: f.enrolledAt, enrolledByName: f.enrolledByName ?? null, rejectReason: f.rejectReason ?? null, thumbs: f.thumbs ?? [] } })
}))

const decideBody = z.object({ decision: z.enum(['approve', 'redo']), reason: z.string().trim().max(200).optional() }).strict()

/** Approve, or ask the guard to enrol again (spec C1), also after approval. Thumbnails are dropped unless the agency keeps photos. */
usersRouter.post('/:id/face', validateBody(decideBody), asyncHandler(async (req, res) => {
  const b = req.body as z.infer<typeof decideBody>
  const f = await FaceTemplate.findOne({ userId: req.params.id })
  if (!f) throw AppError.notFound('Face enrolment')
  // Approve only a pending enrolment. "Redo" also works on an approved face (new look, poor first scan):
  // the guard can no longer start duty until a new enrolment is approved.
  const allowed = b.decision === 'approve' ? f.state === 'pending' : f.state === 'pending' || f.state === 'approved'
  if (!allowed) throw AppError.conflict('This enrolment was already decided', 'ALREADY_DECIDED')
  const t = await Tenant.findById(req.user!.tenantId, { settings: 1 }).lean()
  f.state = b.decision === 'approve' ? 'approved' : 'rejected'
  f.decidedBy = new Types.ObjectId(req.user!.id) as never
  f.decidedAt = new Date()
  f.rejectReason = b.decision === 'redo' ? (b.reason || 'Please enrol again') : undefined
  if (!(b.decision === 'approve' && settingsOf(t).keepFacePhotos)) f.set('thumbs', undefined)
  await f.save()
  await audit(req, { tenantId: req.user!.tenantId, action: b.decision === 'approve' ? 'face.approved' : 'face.redo', targetType: 'user', targetId: String(req.params.id), meta: { reason: b.reason } })
  res.json({ ok: true, face: { state: f.state } })
}))

/** "Allow a new phone": releases the bound phone; the guard's next PIN login binds the new one. */
usersRouter.post('/:id/device/release', asyncHandler(async (req, res) => {
  const d = await Device.findOneAndUpdate({ userId: req.params.id, active: true }, { $set: { active: false, revokedAt: new Date(), revokedBy: req.user!.id } })
  if (!d) throw AppError.notFound('Bound phone')
  await audit(req, { tenantId: req.user!.tenantId, action: 'device.released', targetType: 'user', targetId: String(req.params.id), meta: { deviceUid: d.deviceUid } })
  res.json({ ok: true })
}))

usersRouter.post('/', validateBody(createBody), asyncHandler(async (req, res) => {
  const b = req.body as z.infer<typeof createBody>
  await assertLimit(req.user!.tenantId, b.role)
  await assertSites(b.siteIds)
  const doc = b.role === 'guard'
    ? { role: b.role, name: b.name, phone: b.phone, empId: b.empId, siteIds: b.siteIds, pinHash: await hashSecret(b.pin) }
    : { role: b.role, name: b.name, email: b.email, phone: b.phone, empId: b.empId, siteIds: b.siteIds, passwordHash: await hashSecret(b.password), mustChangePassword: true }
  const u = await User.create(doc)
  await audit(req, { tenantId: req.user!.tenantId, action: 'user.created', targetType: 'user', targetId: String(u._id), meta: { role: b.role } })
  res.status(201).json({ ok: true, user: view(u.toObject()) })
}))

const patchBody = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  empId: z.string().trim().max(30).optional(),
  siteIds: z.array(objectId).max(200).optional(),
  status: z.enum(['active', 'disabled']).optional(),
  resetSecret: z.string().min(4).max(200).optional(),
}).strict()

usersRouter.patch('/:id', validateBody(patchBody), asyncHandler(async (req, res) => {
  const b = req.body as z.infer<typeof patchBody>
  const u = await User.findById(req.params.id)
  if (!u) throw AppError.notFound('User')
  if (String(u._id) === req.user!.id && b.status === 'disabled') throw AppError.badRequest('You cannot disable your own account', 'SELF_DISABLE')
  if (b.status === 'active' && u.status === 'disabled') await assertLimit(req.user!.tenantId, u.role)
  await assertSites(b.siteIds)
  if (b.name !== undefined) u.name = b.name
  if (b.empId !== undefined) u.empId = b.empId
  if (b.siteIds) u.siteIds = b.siteIds.map((s) => new Types.ObjectId(s)) as unknown as typeof u.siteIds
  if (b.status) u.status = b.status
  if (b.resetSecret) {
    if (u.role === 'guard') {
      if (!/^\d{4,6}$/.test(b.resetSecret)) throw AppError.badRequest('PIN must be 4–6 digits', 'WEAK_SECRET')
      u.pinHash = await hashSecret(b.resetSecret)
    } else {
      if (b.resetSecret.length < 8) throw AppError.badRequest('Password must be at least 8 characters', 'WEAK_SECRET')
      u.passwordHash = await hashSecret(b.resetSecret)
      u.mustChangePassword = true
    }
  }
  await u.save()
  await audit(req, { tenantId: req.user!.tenantId, action: 'user.updated', targetType: 'user', targetId: String(u._id), meta: { fields: Object.keys(b).filter((k) => k !== 'resetSecret'), secretReset: Boolean(b.resetSecret) } })
  res.json({ ok: true, user: view(u.toObject()) })
}))
