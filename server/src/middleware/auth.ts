import type { NextFunction, Request, Response } from 'express'
import { can, type Permission, type Role } from '@jgp/shared'
import { User } from '../models/User'
import { continueInTenant } from '../db/tenantContext'
import { verifyAccess } from '../services/auth.service'
import { AppError } from '../utils/AppError'

/**
 * Checks the Bearer token, loads the user inside its tenant, and runs the REST of the
 * request inside that tenant's context (so every query is scoped automatically).
 */
export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const h = req.headers.authorization
  if (!h?.startsWith('Bearer ')) return next(AppError.unauthorized())
  let claims
  try {
    claims = verifyAccess(h.slice(7))
  } catch (e) {
    return next(e)
  }
  const tid = claims.tid
  const sub = claims.sub
  continueInTenant(tid, () => {
    User.findById(sub)
      .lean()
      .then((u) => {
        if (!u || u.status !== 'active') return next(AppError.unauthorized('Account not active', 'ACCOUNT_INACTIVE'))
        req.user = { id: String(u._id), tenantId: String(u.tenantId), role: u.role as Role, name: u.name, siteIds: (u.siteIds ?? []).map(String), ...(u.reviewMode ? { reviewMode: true } : {}) }
        next()
      })
      .catch(next)
  })
}

export const requirePermission =
  (perm: Permission) =>
  (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) return next(AppError.unauthorized())
    if (!can(req.user.role, perm)) return next(AppError.forbidden())
    next()
  }
