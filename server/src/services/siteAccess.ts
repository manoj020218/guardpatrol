import type { Request } from 'express'
import { AppError } from '../utils/AppError'

/** Admins see every site; supervisors and clients only their own siteIds. Returns a Mongo filter on siteId-like fields. */
export function siteScope(req: Request): string[] | null {
  return req.user!.role === 'agency_admin' ? null : req.user!.siteIds
}

export function assertSiteAccess(req: Request, siteId: string): void {
  const scope = siteScope(req)
  if (scope && !scope.includes(siteId)) throw AppError.forbidden('Not your site')
}
