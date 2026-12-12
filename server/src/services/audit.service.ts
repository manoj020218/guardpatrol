import type { Request } from 'express'
import { AuditLog } from '../models/AuditLog'
import { logger } from '../config/logger'

type Entry = { tenantId: string; action: string; targetType?: string; targetId?: string; meta?: Record<string, unknown>; actorLabel?: string }

/** Best-effort audit write: a failed audit never breaks the user's action, but is logged loudly. */
export async function audit(req: Request | null, e: Entry): Promise<void> {
  try {
    await AuditLog.create({
      tenantId: e.tenantId,
      actorId: req?.user?.id,
      actorRole: req?.user?.role,
      actorLabel: e.actorLabel ?? req?.user?.name,
      action: e.action,
      targetType: e.targetType,
      targetId: e.targetId,
      ip: req?.ip,
      meta: e.meta,
    })
  } catch (err) {
    logger.error({ err, action: e.action }, 'audit write failed')
  }
}
