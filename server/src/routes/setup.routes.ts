import { Router } from 'express'
import { authenticate, requirePermission } from '../middleware/auth'
import { asyncHandler } from '../utils/asyncHandler'
import { Site } from '../models/Site'
import { Checkpoint } from '../models/Checkpoint'
import { Route } from '../models/Route'
import { User } from '../models/User'
import { FaceTemplate } from '../models/FaceTemplate'
import { Attendance } from '../models/Attendance'
import { Scan } from '../models/Scan'
import { Tenant } from '../models/Tenant'

/**
 * Setup progress for the dashboard's "Getting started" guide: counts only, one call. Agency admin (tenant.manage).
 * Order of the steps: site → checkpoints (print QR) → route → guards on the site → faces approved → first patrol.
 */
export const setupRouter = Router()
setupRouter.use(authenticate, requirePermission('tenant.manage'))

setupRouter.get('/', asyncHandler(async (req, res) => {
  const me = req.user!
  const [sites, checkpoints, routes, guards, guardsOnSite, guardIds, supervisors, siteEmergency, tenant, duties, scans] = await Promise.all([
    Site.countDocuments({ status: 'active' }),
    Checkpoint.countDocuments({ status: 'active' }),
    Route.countDocuments({ active: true }),
    User.countDocuments({ role: 'guard', status: 'active' }),
    User.countDocuments({ role: 'guard', status: 'active', 'siteIds.0': { $exists: true } }),
    User.find({ role: 'guard', status: 'active' }, { _id: 1 }).lean(),
    User.countDocuments({ role: 'supervisor', status: 'active' }),
    Site.countDocuments({ status: 'active', 'emergency.0': { $exists: true } }),
    Tenant.findById(me.tenantId, { defaultEmergency: 1 }).lean(),
    Attendance.countDocuments({}),
    Scan.countDocuments({ result: 'verified' }),
  ])
  const ids = guardIds.map((g) => g._id)
  const [facesApproved, facesPending] = await Promise.all([
    FaceTemplate.countDocuments({ userId: { $in: ids }, state: 'approved' }),
    FaceTemplate.countDocuments({ userId: { $in: ids }, state: 'pending' }),
  ])
  res.json({
    ok: true,
    counts: { sites, checkpoints, routes, guards, guardsOnSite, facesApproved, facesPending, supervisors, emergency: siteEmergency + ((tenant?.defaultEmergency ?? []).length ? 1 : 0), duties, scans },
  })
}))
