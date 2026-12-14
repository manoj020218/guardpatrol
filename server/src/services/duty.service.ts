import type { Request } from 'express'
import { checkGeofence, localDate } from '@jgp/shared'
import { Attendance } from '../models/Attendance'
import { Site } from '../models/Site'
import { Tenant, settingsOf } from '../models/Tenant'
import { FaceTemplate } from '../models/FaceTemplate'
import { audit } from './audit.service'
import { AppError } from '../utils/AppError'

export type PunchInput = {
  clientEventId: string
  at: Date
  gps: { lat: number; lng: number; acc: number; mock?: boolean }
  faceScore: number
  siteId?: string
  note?: string
}

const OFFLINE_AFTER_MS = 2 * 60_000

const reject = (status: number, code: string, message: string, details?: Record<string, unknown>) => new AppError(status, code, message, details)

/**
 * Face + GPS duty punch from the guard's phone (spec C2, C3).
 * Online: any failed rule rejects (the guard sees it at once and retries).
 * Offline replay: the phone already ran the same rules; anything the server disagrees with is
 * stored as a flag for the supervisor instead of losing the record.
 */
export async function dutyPunch(req: Request, kind: 'in' | 'out', p: PunchInput) {
  const me = req.user!
  const now = new Date()
  const tenant = await Tenant.findById(me.tenantId, { settings: 1 }).lean()
  if (!tenant) throw AppError.notFound('Agency')
  const settings = settingsOf(tenant)
  if (p.at.getTime() > now.getTime() + 5 * 60_000) throw reject(400, 'CLOCK_AHEAD', 'Phone clock is ahead. Set automatic time on the phone.')
  if (now.getTime() - p.at.getTime() > settings.offlineLoginHours * 3_600_000) throw reject(400, 'TOO_OLD', 'This duty record is too old to accept.')
  const offline = now.getTime() - p.at.getTime() > OFFLINE_AFTER_MS

  // Idempotent replay: same event id → same answer.
  const dup = await Attendance.findOne(kind === 'in' ? { 'in.clientEventId': p.clientEventId } : { 'out.clientEventId': p.clientEventId }).lean()
  if (dup) return { attendance: dup, duplicate: true }

  const face = await FaceTemplate.findOne({ userId: me.id }, { state: 1 }).lean()
  if (face?.state !== 'approved') throw reject(409, 'FACE_NOT_APPROVED', 'Your face is not approved yet. Ask your supervisor.')

  const flags: string[] = []
  const fail = (code: string, message: string, extra?: Record<string, unknown>) => {
    if (!offline) throw reject(422, code, message, extra)
    flags.push(code)
  }
  if (p.faceScore < settings.faceThreshold) fail('FACE_NO_MATCH', 'Face did not match. Try again in good light.', { score: p.faceScore })

  const open = await Attendance.findOne({ guardId: me.id, status: 'on_duty' })
  let siteId = p.siteId
  if (kind === 'out') {
    if (!open) throw reject(409, 'NOT_ON_DUTY', 'You are not on duty.')
    siteId = String(open.siteId)
  } else {
    if (open) throw reject(409, 'ALREADY_ON_DUTY', 'You are already on duty.')
    siteId = siteId ?? me.siteIds[0]
    if (!siteId || !me.siteIds.includes(siteId)) throw reject(409, 'NO_SITE', 'No site is assigned to you. Ask your supervisor.')
  }
  const site = await Site.findById(siteId).lean()
  if (!site) throw AppError.notFound('Site')
  const geo = checkGeofence(p.gps, site)
  if (!geo.ok) {
    const msg = { GPS_MOCK: 'Fake location app detected. Turn it off.', GPS_WEAK: 'GPS signal is weak. Step outside and wait a moment.', OUTSIDE_SITE: `You are ${geo.distanceM} m from the site. Check in at the site.` }[geo.code]
    // Leaving the site at check-out is allowed but flagged.
    if (kind === 'out' && geo.code === 'OUTSIDE_SITE') flags.push('OUT_OUTSIDE_SITE')
    else fail(geo.code, msg, { distanceM: geo.distanceM, acc: p.gps.acc })
  }

  const punch = {
    at: p.at, receivedAt: now, clientEventId: p.clientEventId, method: 'face' as const, faceScore: p.faceScore,
    lat: p.gps.lat, lng: p.gps.lng, acc: p.gps.acc, distanceM: geo.distanceM, offline, flags, note: p.note,
  }
  if (kind === 'in') {
    const a = await Attendance.create({ guardId: me.id, guardName: me.name, siteId, shiftDate: localDate(p.at, site.timezone), in: punch })
    await audit(req, { tenantId: me.tenantId, action: 'duty.checkin', targetType: 'attendance', targetId: String(a._id), meta: { offline, flags } })
    return { attendance: a.toObject(), duplicate: false }
  }
  open!.out = punch as never
  open!.status = 'completed'
  open!.workedMin = Math.max(0, Math.round((p.at.getTime() - open!.in.at.getTime()) / 60_000))
  await open!.save()
  await audit(req, { tenantId: me.tenantId, action: 'duty.checkout', targetType: 'attendance', targetId: String(open!._id), meta: { offline, flags } })
  return { attendance: open!.toObject(), duplicate: false }
}

export const attendanceView = (a: Record<string, any>) => ({
  id: String(a._id), guardId: String(a.guardId), guardName: a.guardName ?? null, siteId: String(a.siteId), shiftDate: a.shiftDate, status: a.status,
  in: a.in ? { at: a.in.at, method: a.in.method, faceScore: a.in.faceScore ?? null, distanceM: a.in.distanceM ?? null, acc: a.in.acc ?? null, offline: a.in.offline, flags: a.in.flags ?? [], manualByName: a.in.manualByName ?? null, manualReason: a.in.manualReason ?? null } : null,
  out: a.out ? { at: a.out.at, method: a.out.method, faceScore: a.out.faceScore ?? null, distanceM: a.out.distanceM ?? null, acc: a.out.acc ?? null, offline: a.out.offline, flags: a.out.flags ?? [], manualByName: a.out.manualByName ?? null, manualReason: a.out.manualReason ?? null } : null,
  workedMin: a.workedMin ?? null,
  phone: a.status === 'on_duty' && a.phone?.seenAt ? { seenAt: a.phone.seenAt, offAt: a.phone.offAt ?? null } : null,
  wakeRequestAt: a.wake?.requestAt ?? null, awakeAt: a.wake?.awakeAt ?? null,
})
