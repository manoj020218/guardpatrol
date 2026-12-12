import type { NextFunction, Request, Response } from 'express'
import { computeSubscription, isManagementBlocked } from '@jgp/shared'
import { Tenant } from '../models/Tenant'
import { AppError } from '../utils/AppError'
import { logger } from '../config/logger'

const READ = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * Mount ONLY on management routers (users, sites, checkpoints, routes, schedules…).
 * Never on SOS, duty check-in/out, scan sync, incidents or reports — those keep working
 * after expiry (PROJECT_PLAN §7). Reads always pass.
 */
export async function requireWritableSubscription(req: Request, _res: Response, next: NextFunction): Promise<void> {
  if (READ.has(req.method) || !req.user) return next()
  try {
    const t = await Tenant.findById(req.user.tenantId, { subscription: 1 }).lean()
    if (!t) return next(AppError.notFound('Agency'))
    const { state } = computeSubscription(t.subscription as Parameters<typeof computeSubscription>[0])
    if (isManagementBlocked(state)) {
      return next(new AppError(402, 'SUBSCRIPTION_EXPIRED', state === 'suspended'
        ? 'This account is suspended. Please contact IOTSoft support.'
        : 'Your subscription has ended. Renew to add or change guards, sites and rounds. SOS, duty and reports keep working.'))
    }
    next()
  } catch (err) {
    logger.error({ err }, 'subscription gate check failed — allowing request')
    next()
  }
}
