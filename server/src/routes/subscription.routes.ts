import { Router } from 'express'
import { computeSubscription } from '@jgp/shared'
import { Tenant } from '../models/Tenant'
import { authenticate } from '../middleware/auth'
import { countUsage } from '../services/usage.service'
import { asyncHandler } from '../utils/asyncHandler'
import { AppError } from '../utils/AppError'

/** For the dashboard banner and Subscription page. Never blocked, even when expired. */
export const subscriptionRouter = Router()

subscriptionRouter.get('/', authenticate, asyncHandler(async (req, res) => {
  const t = await Tenant.findById(req.user!.tenantId).lean()
  if (!t) throw AppError.notFound('Agency')
  const view = computeSubscription(t.subscription as Parameters<typeof computeSubscription>[0])
  res.json({ ok: true, subscription: { ...view, plan: t.subscription?.plan ?? 'trial' }, limits: t.limits, usage: await countUsage(String(t._id)), features: t.features })
}))
