import type { NextFunction, Request, Response } from 'express'
import type { ZodTypeAny, z } from 'zod'

/** Validates and replaces req.body with the parsed value (unknown keys stripped). */
export const validateBody =
  <S extends ZodTypeAny>(schema: S) =>
  (req: Request, _res: Response, next: NextFunction): void => {
    const r = schema.safeParse(req.body)
    if (!r.success) return next(r.error)
    req.body = r.data as z.infer<S>
    next()
  }
