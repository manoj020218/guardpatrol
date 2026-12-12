import type { NextFunction, Request, Response } from 'express'
import { ZodError } from 'zod'
import mongoose from 'mongoose'
import { AppError } from '../utils/AppError'
import { logger } from '../config/logger'

/** All errors leave as { ok: false, code, message } (same shape as FireGuard). */
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    if (err.statusCode >= 500) logger.error({ err, path: req.path }, err.message)
    res.status(err.statusCode).json({ ok: false, code: err.code, message: err.statusCode >= 500 ? 'Server error' : err.message, ...(err.details && err.statusCode < 500 ? { details: err.details } : {}) })
    return
  }
  if (err instanceof ZodError) {
    res.status(400).json({ ok: false, code: 'VALIDATION', message: 'Some fields are not valid', errors: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) })
    return
  }
  const e = err as { type?: string; code?: number; keyValue?: Record<string, unknown> }
  if (e?.type === 'entity.parse.failed') {
    res.status(400).json({ ok: false, code: 'INVALID_JSON', message: 'Request body is not valid JSON' })
    return
  }
  if (e?.code === 11000) {
    const field = Object.keys(e.keyValue ?? {})[0] ?? 'value'
    res.status(409).json({ ok: false, code: 'DUPLICATE', message: `This ${field} is already in use` })
    return
  }
  if (err instanceof mongoose.Error.CastError) {
    res.status(400).json({ ok: false, code: 'BAD_ID', message: 'Invalid id' })
    return
  }
  logger.error({ err, path: req.path }, 'unhandled error')
  res.status(500).json({ ok: false, code: 'SERVER_ERROR', message: 'Server error' })
}

export function notFound(_req: Request, res: Response): void {
  res.status(404).json({ ok: false, code: 'NOT_FOUND', message: 'Not found' })
}
