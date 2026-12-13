import type { Request } from 'express'
import { Attendance } from '../models/Attendance'
import { Correction } from '../models/Correction'
import { DayLeave } from '../models/DayLeave'
import { Site } from '../models/Site'
import { AppError } from '../utils/AppError'
import { audit } from './audit.service'
import { DEFAULT_TZ, correctionInstants } from './month.service'

type CorrectionDoc = InstanceType<typeof Correction>

export const correctionView = (c: Record<string, any>) => ({
  id: String(c._id), guardId: String(c.guardId), guardName: c.guardName ?? null, siteId: String(c.siteId), date: c.date, kind: c.kind,
  inTime: c.inTime ?? null, outTime: c.outTime ?? null, reason: c.reason, requestedByName: c.requestedByName ?? null, requestedRole: c.requestedRole ?? null,
  status: c.status, decidedByName: c.decidedByName ?? null, decidedAt: c.decidedAt ?? null, decisionNote: c.decisionNote ?? null, createdAt: c.createdAt,
})

/**
 * Applies an approved correction.
 *  - leave: marks the day as leave.
 *  - times: edits that day's duty (first one), keeping the original times; with no duty that day a
 *    manual duty is created (needs a check-in time). Recorded as manual, never as face-verified.
 */
export async function applyCorrection(req: Request, c: CorrectionDoc): Promise<void> {
  const me = req.user!
  if (c.kind === 'leave') {
    await DayLeave.updateOne({ guardId: c.guardId, date: c.date }, { $setOnInsert: { guardId: c.guardId, date: c.date, correctionId: c._id } }, { upsert: true })
    return
  }
  const site = await Site.findById(c.siteId, { timezone: 1 }).lean()
  const tz = site?.timezone || DEFAULT_TZ
  const duty = await Attendance.findOne({ guardId: c.guardId, shiftDate: c.date }).sort({ 'in.at': 1 })
  const now = new Date()
  const manual = (at: Date) => ({ at, receivedAt: now, clientEventId: `corr-${c._id}-${at.getTime()}`, method: 'manual' as const, offline: false, flags: ['corrected'], manualBy: me.id, manualByName: me.name, manualReason: 'correction', note: c.reason })
  const { inAt, outAt } = correctionInstants(c.date, c.inTime, c.outTime, tz, duty?.in.at)
  if (!inAt) throw AppError.badRequest('Check-in time is needed: there is no duty on that day', 'IN_TIME_REQUIRED')
  if (outAt && outAt.getTime() - inAt.getTime() > 20 * 3600_000) throw AppError.badRequest('A duty cannot be longer than 20 hours', 'TOO_LONG')
  if (outAt && outAt.getTime() > now.getTime() + 5 * 60_000) throw AppError.badRequest('Check-out cannot be in the future', 'IN_FUTURE')

  if (duty) {
    duty.set('correctedFrom', { inAt: duty.in.at, outAt: duty.out?.at })
    duty.set('correctionId', c._id)
    if (c.inTime) { duty.in.at = inAt; duty.in.flags = [...new Set([...(duty.in.flags ?? []), 'corrected'])] }
    if (outAt) {
      if (duty.out) { duty.out.at = outAt; duty.out.flags = [...new Set([...(duty.out.flags ?? []), 'corrected'])] }
      else duty.out = manual(outAt) as never
      duty.status = 'completed'
      duty.workedMin = Math.max(0, Math.round((outAt.getTime() - duty.in.at.getTime()) / 60_000))
    }
    await duty.save()
    return
  }
  await Attendance.create({
    guardId: c.guardId, guardName: c.guardName, siteId: c.siteId, shiftDate: c.date, in: manual(inAt),
    ...(outAt ? { out: manual(outAt), status: 'completed', workedMin: Math.round((outAt.getTime() - inAt.getTime()) / 60_000) } : {}),
    correctionId: c._id,
  })
}

/** Approve / reject. Agency admin or a supervisor of the site; nobody decides their own request (admins may). */
export async function decideCorrection(req: Request, c: CorrectionDoc, decision: 'approve' | 'reject', note?: string) {
  const me = req.user!
  if (c.status !== 'pending') throw AppError.conflict('This request was already decided', 'ALREADY_DECIDED')
  if (me.role !== 'agency_admin' && String(c.requestedBy) === me.id) throw AppError.forbidden('Another supervisor or the admin must decide your own request')
  if (decision === 'approve') await applyCorrection(req, c)
  c.status = decision === 'approve' ? 'approved' : 'rejected'
  c.set({ decidedBy: me.id, decidedByName: me.name, decidedAt: new Date(), decisionNote: note })
  await c.save()
  await audit(req, { tenantId: me.tenantId, action: decision === 'approve' ? 'correction.approved' : 'correction.rejected', targetType: 'correction', targetId: String(c._id), meta: { guardId: String(c.guardId), date: c.date, kind: c.kind } })
}
