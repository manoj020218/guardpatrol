import { Router, type Request } from 'express'
import { Types } from 'mongoose'
import { z } from 'zod'
import { Device } from '../models/Device'
import { Flag } from '../models/Flag'
import { Watcher } from '../models/Sos'
import { Scan } from '../models/Scan'
import { Session } from '../models/Session'
import { Tenant, settingsOf } from '../models/Tenant'
import { authenticate, requirePermission } from '../middleware/auth'
import { validateBody } from '../middleware/validate'
import { audit } from '../services/audit.service'
import { countInRound, openRoundsAt } from '../services/patrol.service'
import { flagView, raiseFlag } from '../services/review.service'
import { assertSiteAccess, siteScope } from '../services/siteAccess'
import { asyncHandler } from '../utils/asyncHandler'
import { AppError } from '../utils/AppError'

const id = (x: unknown) => String(x)

/* ───────────── Review queue (kit A8 / S3, spec D7) ───────────── */

export const reviewsRouter = Router()
reviewsRouter.use(authenticate, requirePermission('reviews.decide'))

const scoped = (req: Request) => {
  const scope = siteScope(req)
  return scope ? { siteId: { $in: scope.map((s) => new Types.ObjectId(s)) } } : {}
}

reviewsRouter.get('/', asyncHandler(async (req, res) => {
  const decided = req.query.status === 'decided'
  const list = await Flag.find({ status: decided ? { $ne: 'open' } : 'open', ...scoped(req) }).sort(decided ? { decidedAt: -1 } : { at: -1 }).limit(200).lean()
  const open = decided ? await Flag.countDocuments({ status: 'open', ...scoped(req) }) : list.length
  res.json({ ok: true, open, flags: list.map(flagView) })
}))

reviewsRouter.get('/count', asyncHandler(async (req, res) => {
  res.json({ ok: true, open: await Flag.countDocuments({ status: 'open', ...scoped(req) }) })
}))

const decideBody = z.object({ decision: z.enum(['accept', 'reject']), note: z.string().trim().min(3, 'Write a short note').max(500) }).strict()

/** Decision with a note (required) — audited. Accept on a saved-for-review scan counts it; accept on NEW_DEVICE binds the phone. */
reviewsRouter.post('/:id/decide', validateBody(decideBody), asyncHandler(async (req, res) => {
  if (!/^[a-f\d]{24}$/i.test(String(req.params.id))) throw AppError.notFound('Review item')
  const me = req.user!
  const b = req.body as z.infer<typeof decideBody>
  const f = await Flag.findById(req.params.id).lean()
  if (!f) throw AppError.notFound('Review item')
  if (f.siteId) assertSiteAccess(req, id(f.siteId))
  if (f.kind === 'device' && me.role !== 'agency_admin') throw AppError.forbidden('Only the agency admin can approve a new phone', 'ADMIN_ONLY')
  if (f.guardId && id(f.guardId) === me.id) throw AppError.forbidden('You cannot decide your own item', 'OWN_ITEM')
  const now = new Date()
  // claim first, so two supervisors deciding at once cannot both apply it
  const claimed = await Flag.findOneAndUpdate({ _id: f._id, status: 'open' }, { $set: { status: b.decision === 'accept' ? 'accepted' : 'rejected', decidedBy: me.id, decidedByName: me.name, decidedAt: now, note: b.note } }, { new: true }).lean()
  if (!claimed) throw AppError.conflict('Already decided', 'ALREADY_DECIDED')

  if (f.kind === 'scan') {
    const s = await Scan.findById(f.refId)
    if (s?.result === 'review') {
      if (b.decision === 'accept') {
        s.result = 'verified'
        const round = (await openRoundsAt(s.siteId, s.checkpointId, s.at)).find((r) => !r.verified.some((v) => id(v) === id(s.checkpointId)))
        if (round) { s.roundId = round._id; await countInRound(round, id(s.checkpointId), s.at, id(s.guardId), [], now) }
      } else s.result = 'refused'
      await s.save()
    }
  }
  if (f.kind === 'device' && b.decision === 'accept') {
    const userId = f.guardId!
    const ev = (f.evidence ?? {}) as { deviceUid?: string; deviceModel?: string }
    await Device.updateMany({ userId, active: true }, { $set: { active: false, revokedAt: now, revokedBy: me.id } })
    await Device.create({ userId, deviceUid: ev.deviceUid, model: ev.deviceModel })
    // the old phone is logged out and its background services stop
    await Session.updateMany({ userId, revokedAt: null }, { revokedAt: now })
    await Watcher.updateMany({ userId, revokedAt: null }, { revokedAt: now })
  }
  await audit(req, { tenantId: me.tenantId, action: `review.${b.decision === 'accept' ? 'accepted' : 'rejected'}`, targetType: `flag_${f.kind}`, targetId: f.refId, actorLabel: me.name, meta: { codes: f.codes, note: b.note, guard: f.guardName } })
  res.json({ ok: true, flag: flagView(claimed) })
}))

/** New phone (D5): login refused, request in the queue for the admin. Returns true when a request was (re)made. */
export async function requestNewDevice(user: { _id: unknown; name: string; siteIds?: unknown[] }, deviceUid: string, deviceModel: string | undefined, prevModel: string | undefined) {
  const f = await raiseFlag({
    kind: 'device', refId: `${id(user._id)}:${deviceUid}`, siteId: user.siteIds?.[0], guardId: user._id, guardName: user.name, codes: ['NEW_DEVICE'], at: new Date(),
    detail: `Wants to log in on ${deviceModel ?? 'a new phone'} (registered: ${prevModel ?? 'another phone'}). Approve to move the guard to this phone; the old phone is logged out.`,
    evidence: { deviceUid, deviceModel, prevModel },
  })
  return f?.status ?? 'open'
}

/** Random face check result from the phone (kit 9). */
export async function faceCheckResult(req: Request, clientId: string, r: { score?: number; cancelled?: boolean }) {
  const me = req.user!
  const s = await Scan.findOne({ clientId, guardId: me.id })
  if (!s?.faceCheck?.state) throw AppError.notFound('Face check')
  if (s.faceCheck.state !== 'pending') return s.faceCheck.state
  const tenant = await Tenant.findById(me.tenantId, { settings: 1 }).lean()
  const threshold = settingsOf(tenant).faceThreshold
  const ok = !r.cancelled && r.score != null && r.score >= threshold
  const state = ok ? 'passed' : r.cancelled ? 'missed' : 'failed'
  s.set('faceCheck', { state, score: r.score, at: new Date() })
  if (!ok) s.flags = [...new Set([...(s.flags ?? []), state === 'failed' ? 'FACE_FAILED' : 'FACE_CHECK_MISSED'])]
  await s.save()
  if (!ok) await flagFace(s.toObject(), state as 'failed' | 'missed', r.score)
  return state
}

export async function flagFace(s: Record<string, any>, state: 'failed' | 'missed', score?: number) {
  await raiseFlag({
    kind: 'face', refId: id(s._id), siteId: s.siteId, guardId: s.guardId, guardName: s.guardName, codes: [state === 'failed' ? 'FACE_FAILED' : 'FACE_CHECK_MISSED'], at: s.at,
    detail: state === 'failed' ? `Random face check at ${s.code}: face did not match (${score ?? 0} %)` : `Random face check at ${s.code} was not done`,
    evidence: { checkpoint: s.code, faceScore: score },
  })
}
