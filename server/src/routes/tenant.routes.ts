import { Router } from 'express'
import { z } from 'zod'
import { Tenant } from '../models/Tenant'
import { authenticate, requirePermission } from '../middleware/auth'
import { requireWritableSubscription } from '../middleware/subscriptionGate'
import { validateBody } from '../middleware/validate'
import { audit } from '../services/audit.service'
import { asyncHandler } from '../utils/asyncHandler'
import { AppError } from '../utils/AppError'
import { emergencyList } from '../utils/zod'

/** Agency settings: default emergency numbers, face threshold, photo keeping. Agency admin. */
export const tenantRouter = Router()
tenantRouter.use(authenticate, requirePermission('tenant.manage'))

const view = (t: Record<string, any>) => ({ id: String(t._id), name: t.name, city: t.city ?? null, defaultEmergency: t.defaultEmergency ?? [], settings: t.settings, branding: t.branding ?? {} })

/** PNG or JPEG by its first bytes, ≤ 150 kB. */
const logoB64 = z.string().max(210_000).refine((s) => {
  const b = Buffer.from(s, 'base64')
  return b.length > 0 && b.length <= 150_000 && ((b[0] === 0x89 && b[1] === 0x50) || (b[0] === 0xff && b[1] === 0xd8))
}, 'Logo must be a PNG or JPEG under 150 kB')

/** Header brand for every signed-in user (web header, client portal) — F4. */
export const brandRouter = Router()
brandRouter.use(authenticate)
brandRouter.get('/', asyncHandler(async (req, res) => {
  const t = await Tenant.findById(req.user!.tenantId, { name: 1, branding: 1 }).lean()
  if (!t) throw AppError.notFound('Agency')
  const b = (t.branding ?? {}) as { logo?: string; color?: string; contactLine?: string }
  res.json({ ok: true, brand: { name: t.name, contactLine: b.contactLine ?? null, color: b.color ?? null, logo: b.logo ?? null } })
}))

tenantRouter.get('/', asyncHandler(async (req, res) => {
  const t = await Tenant.findById(req.user!.tenantId).lean()
  if (!t) throw AppError.notFound('Agency')
  res.json({ ok: true, tenant: view(t) })
}))

const patch = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  city: z.string().trim().max(80).optional(),
  branding: z.object({ contactLine: z.string().trim().max(160), reportHeader: z.string().trim().max(120), color: z.enum(['#16233F', '#0F766E', '#7F1D1D']), logo: logoB64.nullable() }).partial().strict().optional(),
  defaultEmergency: emergencyList.optional(),
  settings: z.object({
    faceThreshold: z.number().int().min(40).max(95),
    randomFaceRate: z.number().min(0).max(1),
    keepFacePhotos: z.boolean(),
    backupChannel: z.enum(['whatsapp', 'none']),
    sosToClient: z.boolean(),
    wakeAfterMin: z.number().int().min(0).max(60),
    phoneOffAfterMin: z.number().int().min(3).max(60),
    sosAdminAfterSec: z.number().int().min(30).max(1800),
    sosClientAfterSec: z.number().int().min(60).max(3600),
    attendance: z.object({
      lateAfterMin: z.number().int().min(0).max(240),
      earlyBeforeMin: z.number().int().min(0).max(240),
      otAfterMin: z.number().int().min(60).max(1440),
      halfDayBelowMin: z.number().int().min(0).max(720),
    }).partial().strict(),
  }).partial().strict().optional(),
}).strict()

tenantRouter.patch('/', requireWritableSubscription, validateBody(patch), asyncHandler(async (req, res) => {
  const b = req.body as z.infer<typeof patch>
  const set: Record<string, unknown> = {}
  if (b.name) set.name = b.name
  if (b.city !== undefined) set.city = b.city
  if (b.defaultEmergency) set.defaultEmergency = b.defaultEmergency
  for (const [k, v] of Object.entries(b.branding ?? {})) set[`branding.${k}`] = v
  for (const [k, v] of Object.entries(b.settings ?? {})) {
    if (k === 'attendance') for (const [ak, av] of Object.entries(v as Record<string, unknown>)) set[`settings.attendance.${ak}`] = av
    else set[`settings.${k}`] = v
  }
  const t = await Tenant.findByIdAndUpdate(req.user!.tenantId, { $set: set }, { new: true, runValidators: true }).lean()
  if (!t) throw AppError.notFound('Agency')
  await audit(req, { tenantId: req.user!.tenantId, action: 'tenant.updated', meta: { fields: Object.keys(set) } })
  res.json({ ok: true, tenant: view(t) })
}))
