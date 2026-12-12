import { Router } from 'express'
import { z } from 'zod'
import { Site } from '../models/Site'
import { Tenant } from '../models/Tenant'
import { authenticate, requirePermission } from '../middleware/auth'
import { requireWritableSubscription } from '../middleware/subscriptionGate'
import { validateBody } from '../middleware/validate'
import { audit } from '../services/audit.service'
import { siteScope } from '../services/siteAccess'
import { asyncHandler } from '../utils/asyncHandler'
import { AppError } from '../utils/AppError'
import { emergencyList } from '../utils/zod'

export const sitesRouter = Router()
sitesRouter.use(authenticate)

const body = z.object({
  name: z.string().trim().min(2).max(120),
  clientName: z.string().trim().max(120).optional(),
  address: z.string().trim().max(300).optional(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  radiusM: z.number().int().min(20).max(3000).optional(),
  minAccuracyM: z.number().int().min(5).max(500).optional(),
  emergency: emergencyList.optional(),
})

const view = (s: Record<string, any>) => ({
  id: String(s._id), name: s.name, clientName: s.clientName ?? null, address: s.address ?? null, lat: s.lat, lng: s.lng,
  radiusM: s.radiusM, minAccuracyM: s.minAccuracyM, timezone: s.timezone, emergency: s.emergency ?? [], status: s.status,
})

sitesRouter.get('/', requirePermission('sites.view'), asyncHandler(async (req, res) => {
  const scope = siteScope(req)
  const sites = await Site.find({ status: 'active', ...(scope ? { _id: { $in: scope } } : {}) }).sort({ name: 1 }).lean()
  res.json({ ok: true, sites: sites.map(view) })
}))

sitesRouter.post('/', requirePermission('sites.manage'), requireWritableSubscription, validateBody(body), asyncHandler(async (req, res) => {
  const tenant = await Tenant.findById(req.user!.tenantId, { limits: 1 }).lean()
  const count = await Site.countDocuments({ status: 'active' })
  if (tenant && count >= tenant.limits.sites) throw AppError.limit(`Your plan allows ${tenant.limits.sites} sites.`)
  const s = await Site.create(req.body)
  await audit(req, { tenantId: req.user!.tenantId, action: 'site.created', targetType: 'site', targetId: String(s._id) })
  res.status(201).json({ ok: true, site: view(s.toObject()) })
}))

sitesRouter.patch('/:id', requirePermission('sites.manage'), requireWritableSubscription,
  validateBody(body.partial().extend({ status: z.enum(['active', 'archived']).optional() }).strict()),
  asyncHandler(async (req, res) => {
    const s = await Site.findById(req.params.id)
    if (!s) throw AppError.notFound('Site')
    if (req.body.status === 'active' && s.status === 'archived') {
      const tenant = await Tenant.findById(req.user!.tenantId, { limits: 1 }).lean()
      if (tenant && (await Site.countDocuments({ status: 'active' })) >= tenant.limits.sites) throw AppError.limit(`Your plan allows ${tenant.limits.sites} sites.`)
    }
    s.set(req.body)
    await s.save()
    await audit(req, { tenantId: req.user!.tenantId, action: 'site.updated', targetType: 'site', targetId: String(s._id), meta: { fields: Object.keys(req.body) } })
    res.json({ ok: true, site: view(s.toObject()) })
  }))
