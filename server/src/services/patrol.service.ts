import { randomBytes } from 'node:crypto'
import type { Request } from 'express'
import { Types } from 'mongoose'
import { addDays, checkScanGps, endsAt as endsAtOf, eventTime, isOpen, localDate, pickFaceCheck, planRounds, roundStatus, sequenceFlags, TOKEN_RE, type RouteSchedule } from '@jgp/shared'
import { REVIEW_ACCURACY_M, REVIEW_RADIUS_M } from '../utils/reviewMode'
import { Alert } from '../models/Alert'
import { Attendance } from '../models/Attendance'
import { Checkpoint } from '../models/Checkpoint'
import { Round } from '../models/Round'
import { Route } from '../models/Route'
import { Scan } from '../models/Scan'
import { Site } from '../models/Site'
import { Tenant, settingsOf } from '../models/Tenant'
import { runUnscoped, runWithTenant } from '../db/tenantContext'
import { logger } from '../config/logger'
import { AppError } from '../utils/AppError'
import { flagFace, raiseFlag } from './review.service'
import type { ClientClock } from '../utils/clientClock'

/** `JGP1.<code>.<22 random chars>` — 128 bits; nothing else readable in the QR (C1). */
export const newToken = (code: string) => `JGP1.${code}.${randomBytes(16).toString('base64url')}`

const id = (x: unknown) => String(x)

/**
 * Make the rounds of yesterday / today / tomorrow (site time) for the given routes of the
 * CURRENT tenant. Idempotent (unique routeId + dueAt). Rounds already over are not made, so a
 * route created at 03:00 does not start with a night of "missed" rounds.
 */
export async function syncRounds(routeIds?: string[], now = new Date()): Promise<number> {
  const routes = await Route.find({ active: true, ...(routeIds ? { _id: { $in: routeIds } } : {}) }).lean()
  if (!routes.length) return 0
  const sites = new Map((await Site.find({ _id: { $in: routes.map((r) => r.siteId) } }, { timezone: 1, status: 1 }).lean()).map((s) => [id(s._id), s]))
  const cps = new Map((await Checkpoint.find({ _id: { $in: routes.flatMap((r) => r.stops.map((s) => s.checkpointId)) }, status: 'active' }).lean()).map((c) => [id(c._id), c]))
  let made = 0
  for (const r of routes) {
    const site = sites.get(id(r.siteId))
    const stops = r.stops.map((s) => ({ s, c: cps.get(id(s.checkpointId)) })).filter((x) => x.c)
    if (!site || site.status !== 'active' || !stops.length) continue
    const today = localDate(now, site.timezone)
    const sched = r.schedule as unknown as RouteSchedule
    const ops = [addDays(today, -1), today, addDays(today, 1)].flatMap((date) =>
      planRounds(date, sched, site.timezone, id(r._id))
        .filter((p) => endsAtOf({ dueAt: p.dueAt, graceMin: sched.graceMin, maxMin: sched.maxMin }) > now)
        .map((p) => ({
          updateOne: {
            filter: { routeId: r._id, dueAt: p.dueAt },
            update: {
              $setOnInsert: {
                tenantId: r.tenantId, siteId: r.siteId, routeId: r._id, routeName: r.name, shiftDate: date, dueAt: p.dueAt,
                endsAt: endsAtOf({ dueAt: p.dueAt, graceMin: sched.graceMin, maxMin: sched.maxMin }),
                graceMin: sched.graceMin, minMin: sched.minMin, maxMin: sched.maxMin, random: p.random, ordered: r.ordered, status: 'scheduled',
                stops: stops.map(({ s, c }) => ({ checkpointId: c!._id, code: c!.code, name: c!.name, mandatory: s.mandatory, critical: c!.critical, lat: c!.lat, lng: c!.lng })),
              },
            },
            upsert: true,
          },
        })),
    )
    if (ops.length) made += (await Round.bulkWrite(ops as never, { ordered: false })).upsertedCount
  }
  return made
}

/** After a route edit: drop its rounds that have not opened yet (no scans), then make them again. */
export async function replanRoute(routeId: string, now = new Date()): Promise<void> {
  const rounds = await Round.find({ routeId, status: 'scheduled', verified: { $size: 0 }, dueAt: { $gt: now } }, { dueAt: 1, graceMin: 1 }).lean()
  const notOpen = rounds.filter((r) => r.dueAt.getTime() - (r.graceMin ?? 0) * 60_000 > now.getTime()).map((r) => r._id)
  if (notOpen.length) await Round.deleteMany({ _id: { $in: notOpen } })
  await syncRounds([routeId], now)
}

/** Close rounds whose time is over (all tenants): partial / missed → alert (C6). */
export async function closeRounds(now = new Date()): Promise<number> {
  return runUnscoped(async () => {
    const due = await Round.find({ status: { $in: ['scheduled', 'in_progress'] }, endsAt: { $lt: now } }).limit(2000).lean()
    for (const r of due) {
      const status = roundStatus({ dueAt: r.dueAt, graceMin: r.graceMin ?? 0, maxMin: r.maxMin ?? 0, mandatory: r.stops.filter((s) => s.mandatory).map((s) => id(s.checkpointId)), verified: r.verified.map(id), firstScanAt: r.firstScanAt ?? null }, now)
      await Round.updateOne({ _id: r._id, status: r.status }, { status })
      if (status === 'missed' || status === 'partial') {
        const left = r.stops.filter((s) => !r.verified.some((v) => id(v) === id(s.checkpointId))).map((s) => s.code)
        const when = r.dueAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' })
        await Alert.updateOne(
          { roundId: r._id, kind: status === 'missed' ? 'round_missed' : 'round_partial' },
          { $setOnInsert: { tenantId: r.tenantId, siteId: r.siteId, at: now, text: status === 'missed' ? `${r.routeName} ${when}: round missed` : `${r.routeName} ${when}: ${left.length} checkpoint${left.length === 1 ? '' : 's'} not scanned (${left.join(', ')})` } },
          { upsert: true },
        ).catch(() => undefined)
      }
    }
    return due.length
  })
}

/** One pass of the patrol job: make rounds for every agency with routes, then close finished ones. */
export async function patrolTick(now = new Date()): Promise<void> {
  const tenants = await runUnscoped(() => Route.distinct('tenantId', { active: true }))
  for (const t of tenants) {
    try { await runWithTenant(id(t), () => syncRounds(undefined, now)) } catch (err) { logger.warn({ err, tenantId: id(t) }, 'round planning failed') }
  }
  await closeRounds(now)
  await expireFaceChecks(now)
}

/** Random face check asked but never answered (app closed, phone off) → FACE_CHECK_MISSED in the queue. */
export async function expireFaceChecks(now = new Date()): Promise<number> {
  const stale = await runUnscoped(() => Scan.find({ 'faceCheck.state': 'pending', at: { $lt: new Date(now.getTime() - 10 * 60_000) } }).limit(500).lean())
  for (const s of stale) {
    await runWithTenant(id(s.tenantId), async () => {
      const r = await Scan.updateOne({ _id: s._id, 'faceCheck.state': 'pending' }, { $set: { 'faceCheck.state': 'missed' }, $addToSet: { flags: 'FACE_CHECK_MISSED' } })
      if (r.modifiedCount) await flagFace(s, 'missed')
    })
  }
  return stale.length
}

export function startPatrolJob(everyMs = 60_000): () => void {
  let busy = false
  const run = () => {
    if (busy) return
    busy = true
    patrolTick().catch((err) => logger.error({ err }, 'patrol job failed')).finally(() => { busy = false })
  }
  const timer = setInterval(run, everyMs)
  setTimeout(run, 5_000)
  return () => clearInterval(timer)
}

export const roundView = (r: Record<string, any>, opts: { now?: Date } = {}) => {
  const verified = (r.verified ?? []).map(id)
  return {
    id: id(r._id), routeId: id(r.routeId), routeName: r.routeName, siteId: id(r.siteId), shiftDate: r.shiftDate,
    dueAt: r.dueAt, endsAt: r.endsAt, graceMin: r.graceMin, random: r.random, ordered: r.ordered, status: r.status,
    open: opts.now ? isOpen({ dueAt: r.dueAt, graceMin: r.graceMin ?? 0, maxMin: r.maxMin ?? 0 }, opts.now) : undefined,
    firstScanAt: r.firstScanAt ?? null, doneAt: r.doneAt ?? null, flags: r.flags ?? [],
    stops: (r.stops ?? []).map((s: any) => ({ checkpointId: id(s.checkpointId), code: s.code, name: s.name, mandatory: s.mandatory, critical: s.critical, done: verified.includes(id(s.checkpointId)) })),
    done: verified.length, total: (r.stops ?? []).length,
  }
}

export const scanView = (s: Record<string, any>) => ({
  id: id(s._id), roundId: s.roundId ? id(s.roundId) : null, checkpointId: s.checkpointId ? id(s.checkpointId) : null, code: s.code ?? null,
  guardId: id(s.guardId), guardName: s.guardName ?? null, siteId: s.siteId ? id(s.siteId) : null, at: s.at, result: s.result, reason: s.reason ?? null,
  distanceM: s.distanceM ?? null, acc: s.acc ?? null, flags: s.flags ?? [], offline: Boolean(s.offline), note: s.note ?? null,
  faceCheck: s.faceCheck?.state ?? null,
})

export type ScanInput = {
  clientId: string
  token: string
  at: Date
  gps: { lat: number; lng: number; acc: number; mock?: boolean }
  /** Guard pressed "Save for review" on the weak-GPS / too-far screen. */
  saveForReview?: boolean
  note?: string
  /** Phone's monotonic clock (ms since boot) at the scan — real time even if the phone clock is wrong. */
  elapsed?: number
}

const OFFLINE_AFTER_MS = 2 * 60_000

/**
 * Guard scans a checkpoint QR (kit 7 → 8a–8d). Checks in order: QR → GPS accuracy → radius →
 * order / speed. Wrong / old QR and fake GPS are stored as refused (supervisor sees them); a weak
 * or far fix is stored only if the guard saves it for review.
 */
export async function scanCheckpoint(req: Request, p: ScanInput, clock: ClientClock = {}) {
  const me = req.user!
  const now = new Date()
  const dup = await Scan.findOne({ clientId: p.clientId }).lean()
  if (dup) return { duplicate: true, ...(await answerFor(dup, now)) }

  const duty = await Attendance.findOne({ guardId: me.id, status: 'on_duty' }, { siteId: 1 }).lean()
  if (!duty) throw new AppError(409, 'NOT_ON_DUTY', 'Start duty before scanning checkpoints.')
  const tenant = await Tenant.findById(me.tenantId, { settings: 1 }).lean()
  const settings = settingsOf(tenant)
  const maxOld = settings.offlineLoginHours * 3_600_000
  // D4: real time of the scan from the phone's monotonic clock / clock difference; old apps: phone time.
  const t = eventTime({ at: p.at, elapsed: p.elapsed }, clock, now)
  if (t.source === 'phone' && p.at.getTime() > now.getTime() + 5 * 60_000) throw new AppError(400, 'CLOCK_AHEAD', 'Phone clock is ahead. Set automatic time on the phone.')
  if (now.getTime() - t.at.getTime() > maxOld) throw new AppError(400, 'TOO_OLD', 'This scan is too old to accept.')
  const offline = now.getTime() - t.at.getTime() > OFFLINE_AFTER_MS
  const at = offline ? t.at : now
  const timeFlags = t.changed ? ['TIME_CHANGED'] : []
  const site = await Site.findById(duty.siteId).lean()
  if (!site) throw AppError.notFound('Site')
  const base = { clientId: p.clientId, guardId: me.id, guardName: me.name, at, clientAt: p.at, lat: p.gps.lat, lng: p.gps.lng, acc: p.gps.acc, mock: Boolean(p.gps.mock), offline, note: p.note }
  const flagScan = (s: Record<string, any>, detail: string) => raiseFlag({
    kind: 'scan', refId: id(s._id), siteId: site._id, guardId: me.id, guardName: me.name, codes: s.flags ?? [], detail, at,
    evidence: { acc: Math.round(p.gps.acc), distanceM: s.distanceM, mock: Boolean(p.gps.mock), offline, phoneAt: p.at, checkpoint: s.code },
  })

  // 1 · QR
  const token = p.token.trim()
  if (!TOKEN_RE.test(token)) return { result: 'wrong' as const, reason: 'UNKNOWN_QR' }
  let cp = await Checkpoint.findOne({ token, status: 'active' }).lean()
  let reason: string | null = null
  if (!cp) {
    const old = await Checkpoint.findOne({ oldTokens: token }).lean()
    if (!old) return { result: 'wrong' as const, reason: 'UNKNOWN_QR' }
    cp = old
    reason = 'REVOKED_QR'
  } else if (cp.revoked) reason = 'REVOKED_QR'
  else if (id(cp.siteId) !== id(site._id)) reason = 'WRONG_SITE_QR'
  if (reason) {
    const other = reason === 'WRONG_SITE_QR' ? await Site.findById(cp.siteId, { name: 1 }).lean() : null
    const s = await Scan.create({ ...base, siteId: site._id, checkpointId: cp._id, code: cp.code, result: 'refused', reason, flags: [reason, ...timeFlags] })
    const text = `${me.name} scanned ${reason === 'REVOKED_QR' ? 'an old / revoked' : 'another site\'s'} QR (${cp.code}${other ? ` · ${other.name}` : ''})`
    await Alert.create({ siteId: site._id, kind: 'wrong_qr', scanId: s._id, at, text })
    await flagScan(s, text)
    return { result: 'wrong' as const, reason, checkpoint: { code: cp.code, name: cp.name }, otherSite: other?.name ?? null, scan: scanView(s.toObject()) }
  }

  // 2 + 3 · GPS accuracy, then radius
  const gps = me.reviewMode ? checkScanGps(p.gps, { ...cp, radiusM: REVIEW_RADIUS_M }, REVIEW_ACCURACY_M) : checkScanGps(p.gps, cp, site.minAccuracyM)
  const cpInfo = { id: id(cp._id), code: cp.code, name: cp.name, critical: cp.critical, indoor: cp.indoor }
  if (gps.kind === 'mock') {
    const s = await Scan.create({ ...base, siteId: site._id, checkpointId: cp._id, code: cp.code, result: 'refused', reason: 'MOCK_LOCATION', flags: ['MOCK_LOCATION', ...timeFlags] })
    await Alert.create({ siteId: site._id, kind: 'scan_review', scanId: s._id, at, text: `${me.name}: fake location app at ${cp.code}` })
    await flagScan(s, `Fake location app was on when ${cp.code} · ${cp.name} was scanned. Scan refused.`)
    return { result: 'mock' as const, reason: 'MOCK_LOCATION', checkpoint: cpInfo }
  }
  if (gps.kind === 'weak' || gps.kind === 'far') {
    const detail = gps.kind === 'weak' ? { acc: Math.round(p.gps.acc), needAcc: gps.needAcc, distanceM: gps.distanceM } : { distanceM: gps.distanceM, allowedM: gps.allowedM, acc: Math.round(p.gps.acc) }
    if (!p.saveForReview) return { result: gps.kind, checkpoint: cpInfo, ...detail }
    const flag = gps.kind === 'weak' ? 'GPS_WEAK' : 'GPS_OUT_OF_RANGE'
    const s = await Scan.create({ ...base, siteId: site._id, checkpointId: cp._id, code: cp.code, distanceM: gps.distanceM, result: 'review', reason: flag, flags: [flag, ...timeFlags] })
    const text = `${me.name} saved ${cp.code} for review: ${gps.kind === 'weak' ? `GPS ±${Math.round(p.gps.acc)} m` : `${gps.distanceM} m away`}`
    await Alert.create({ siteId: site._id, kind: 'scan_review', scanId: s._id, at, text })
    await flagScan(s, `${cp.code} · ${cp.name}: ${gps.kind === 'weak' ? `GPS accuracy ±${Math.round(p.gps.acc)} m (needs ±${gps.needAcc} m)` : `scanned ${gps.distanceM} m away (allowed ${gps.allowedM} m)`}. Accept to count it for the round.`)
    return { result: 'review' as const, checkpoint: cpInfo, ...detail, scan: scanView(s.toObject()) }
  }

  // 4 · round, order, speed
  // Offline uploads may arrive after the round was closed as missed / partial: they still count (D1).
  const rounds = await openRoundsAt(site._id, cp._id, at)
  const round = rounds.find((r) => !r.verified.some((v) => id(v) === id(cp!._id)))
  const flags = [...gps.flags, ...timeFlags]
  if (!round) {
    const already = rounds.length > 0
    if (!already) flags.push('NOT_IN_ROUND')
    const s = await Scan.create({ ...base, siteId: site._id, checkpointId: cp._id, code: cp.code, distanceM: gps.distanceM, result: 'verified', flags })
    await flagScan(s, `${cp.code} · ${cp.name}`)
    return { result: 'ok' as const, already, checkpoint: cpInfo, distanceM: gps.distanceM, acc: Math.round(p.gps.acc), flags, round: null, scan: scanView(s.toObject()) }
  }
  const prevScan = await Scan.findOne({ roundId: round._id, result: 'verified' }).sort({ at: -1 }).lean()
  flags.push(...sequenceFlags({
    ordered: Boolean(round.ordered), stops: round.stops.map((s) => ({ id: id(s.checkpointId), mandatory: Boolean(s.mandatory) })), verified: round.verified.map(id), cpId: id(cp._id),
    prev: prevScan && prevScan.lat != null ? { at: prevScan.at, lat: prevScan.lat, lng: prevScan.lng! } : null, at, here: p.gps,
  }))
  // Kit 9: random face check — decided once per round at its first scan (rate per agency); not for offline uploads.
  const faceCheck = !offline && await faceCheckHere(round, id(cp._id), settings.randomFaceRate, now)
  const s = await Scan.create({ ...base, siteId: site._id, roundId: round._id, checkpointId: cp._id, code: cp.code, distanceM: gps.distanceM, result: 'verified', flags, ...(faceCheck ? { faceCheck: { state: 'pending' } } : {}) })
  const updated = await countInRound(round, id(cp._id), at, me.id, flags, now)
  await flagScan(s, `${cp.code} · ${cp.name} · ${round.routeName}`)
  const firstScanAt = updated?.firstScanAt ?? at
  return { result: 'ok' as const, already: false, checkpoint: cpInfo, distanceM: gps.distanceM, acc: Math.round(p.gps.acc), flags, onTime: firstScanAt <= new Date(round.dueAt.getTime() + (round.graceMin ?? 0) * 60_000), round: roundView(updated ?? round, { now }), scan: scanView(s.toObject()), faceCheck: Boolean(faceCheck) }
}

/** Rounds of the site that were open at `at` and include this checkpoint (any status but cancelled). */
export async function openRoundsAt(siteId: unknown, cpId: unknown, at: Date) {
  const rounds = await Round.find({ siteId, status: { $ne: 'cancelled' }, 'stops.checkpointId': cpId, dueAt: { $lte: new Date(at.getTime() + 180 * 60_000), $gte: new Date(at.getTime() - 24 * 3_600_000) } }).sort({ dueAt: 1 }).lean()
  return rounds.filter((r) => isOpen({ dueAt: r.dueAt, graceMin: r.graceMin ?? 0, maxMin: r.maxMin ?? 0 }, at))
}

/**
 * A verified scan counts for its round. Status is worked out at server time `now`, so a late
 * offline upload turns a "missed" round into partial / completed, and the round alert says so.
 */
export async function countInRound(round: Record<string, any>, cpId: string, at: Date, guardId: string, flags: string[], now: Date) {
  const verified = [...new Set([...round.verified.map(id), cpId])]
  const firstScanAt = round.firstScanAt && round.firstScanAt < at ? round.firstScanAt : at
  const lastScanAt = round.lastScanAt && round.lastScanAt > at ? round.lastScanAt : at
  const status = roundStatus({ dueAt: round.dueAt, graceMin: round.graceMin ?? 0, maxMin: round.maxMin ?? 0, mandatory: round.stops.filter((x: any) => x.mandatory).map((x: any) => id(x.checkpointId)), verified, firstScanAt }, now)
  const finished = status === 'completed' || status === 'late'
  const fast = finished && lastScanAt.getTime() - firstScanAt.getTime() < (round.minMin ?? 0) * 60_000
  const roundFlags = [...new Set([...(round.flags ?? []), ...flags.filter((f) => f !== 'INDOOR_GPS_SKIPPED' && f !== 'NOT_IN_ROUND'), ...(fast ? ['FAST_SCAN'] : [])])]
  const updated = await Round.findOneAndUpdate(
    { _id: round._id, verified: { $ne: new Types.ObjectId(cpId) } },
    { $addToSet: { verified: new Types.ObjectId(cpId), guardIds: new Types.ObjectId(guardId) }, $set: { status, firstScanAt, lastScanAt, flags: roundFlags, ...(finished ? { doneAt: lastScanAt } : {}) } },
    { new: true },
  ).lean()
  if (updated && (round.status === 'missed' || round.status === 'partial') && status !== round.status) {
    const when = hhmm(round.dueAt)
    await Alert.updateMany({ roundId: round._id, kind: { $in: ['round_missed', 'round_partial'] } }, { $set: { text: `${round.routeName} ${when}: offline scans arrived later — now ${status}` } })
  }
  if (updated && fast && !(round.flags ?? []).includes('FAST_SCAN')) {
    await raiseFlag({ kind: 'round', refId: id(round._id), siteId: round.siteId, guardId, guardName: null, codes: ['FAST_SCAN'], at: lastScanAt,
      detail: `${round.routeName} ${hhmm(round.dueAt)} done in ${Math.max(1, Math.round((lastScanAt.getTime() - firstScanAt.getTime()) / 60_000))} min (minimum ${round.minMin} min)`, evidence: { round: round.routeName } })
  }
  return updated
}

const hhmm = (d: Date) => d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' })

/** Is the random face check of this round at this checkpoint? Decides (once, race-safe) at the round's first scan. */
async function faceCheckHere(round: Record<string, any>, cpId: string, rate: number, now: Date): Promise<boolean> {
  let pick: unknown = round.faceCheck?.decidedAt ? round.faceCheck.cpId ?? null : undefined
  if (pick === undefined) {
    const done = new Set(round.verified.map(id))
    const remaining = round.stops.filter((x: any) => !done.has(id(x.checkpointId)))
    // the current checkpoint first, so "1 in N rounds" can also land on the first scan
    const ordered = [...remaining.filter((x: any) => id(x.checkpointId) === cpId), ...remaining.filter((x: any) => id(x.checkpointId) !== cpId)]
    const k = pickFaceCheck(rate, ordered.length)
    const cp = k === null ? null : ordered[k].checkpointId
    const claimed = await Round.updateOne({ _id: round._id, 'faceCheck.decidedAt': { $exists: false } }, { $set: { faceCheck: { cpId: cp, decidedAt: now } } })
    pick = claimed.modifiedCount ? cp : (await Round.findById(round._id, { faceCheck: 1 }).lean())?.faceCheck?.cpId ?? null
  }
  return pick != null && id(pick) === cpId
}

/** Same answer for a repeated upload of the same scan (idempotent). */
async function answerFor(s: Record<string, any>, now: Date) {
  const cp = s.checkpointId ? await Checkpoint.findById(s.checkpointId, { code: 1, name: 1, critical: 1, indoor: 1 }).lean() : null
  const round = s.roundId ? await Round.findById(s.roundId).lean() : null
  const result = s.result === 'verified' ? 'ok' : s.result === 'review' ? 'review' : s.reason === 'MOCK_LOCATION' ? 'mock' : 'wrong'
  return { result, reason: s.reason ?? null, checkpoint: cp ? { id: id(cp._id), code: cp.code, name: cp.name, critical: cp.critical, indoor: cp.indoor } : null, distanceM: s.distanceM ?? null, acc: s.acc ?? null, flags: s.flags ?? [], round: round ? roundView(round, { now }) : null, scan: scanView(s) }
}

/** Shift-relevant rounds for the guard's site: open now, the next ones, and today's finished ones. */
export async function guardRounds(siteId: string, now = new Date()) {
  const rounds = await Round.find({ siteId, dueAt: { $gte: new Date(now.getTime() - 14 * 3_600_000), $lte: new Date(now.getTime() + 14 * 3_600_000) } }).sort({ dueAt: 1 }).lean()
  // Random rounds stay hidden until they open (kit A4: "time hidden from guards").
  return rounds.filter((r) => !r.random || now >= new Date(r.dueAt.getTime() - (r.graceMin ?? 0) * 60_000)).map((r) => roundView(r, { now }))
}
