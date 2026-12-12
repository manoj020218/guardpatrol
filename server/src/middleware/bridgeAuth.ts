import { timingSafeEqual } from 'node:crypto'
import type { NextFunction, Request, Response } from 'express'
import { env } from '../config/env'
import { AppError } from '../utils/AppError'

/** Billing platform → this API. Constant-time check of X-Bridge-Secret (FireGuard pattern). */
export function bridgeAuth(req: Request, _res: Response, next: NextFunction): void {
  const got = req.headers['x-bridge-secret']
  if (typeof got !== 'string' || !got) return next(AppError.unauthorized('Missing X-Bridge-Secret'))
  const a = Buffer.from(got)
  const b = Buffer.from(env.BRIDGE_SECRET)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return next(AppError.unauthorized('Invalid X-Bridge-Secret'))
  next()
}
