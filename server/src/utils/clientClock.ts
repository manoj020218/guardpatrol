import type { Request } from 'express'

/** Phone clock at upload time (headers set by the guard app on every call) — D4 time check. */
export type ClientClock = { sentAt?: Date | null; sentElapsed?: number | null }

export function clientClock(req: Request): ClientClock {
  const t = req.header('x-client-time')
  const e = req.header('x-client-elapsed')
  const sentAt = t ? new Date(t) : null
  const sentElapsed = e && /^\d{1,15}$/.test(e) ? Number(e) : null
  return { sentAt: sentAt && !Number.isNaN(sentAt.getTime()) ? sentAt : null, sentElapsed }
}
