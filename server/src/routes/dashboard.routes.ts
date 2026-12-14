import { Router } from 'express'
import { Types } from 'mongoose'
import { CATEGORY_LABEL, addDays, isOpen, localDate, type IncidentCategory } from '@jgp/shared'
import { Alert } from '../models/Alert'
import { Attendance } from '../models/Attendance'
import { Flag } from '../models/Flag'
import { Incident } from '../models/Incident'
import { Round } from '../models/Round'
import { Site } from '../models/Site'
import { Sos } from '../models/Sos'
import { User } from '../models/User'
import { authenticate, requirePermission } from '../middleware/auth'
import { DEFAULT_TZ, hhmmLocal } from '../services/month.service'
import { siteScope } from '../services/siteAccess'
import { asyncHandler } from '../utils/asyncHandler'

const id = (x: unknown) => String(x)
const ENDED = ['completed', 'late', 'partial', 'missed']
const done = (s: string) => s === 'completed' || s === 'late'
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : null)
const ALERT_TONE: Record<string, 'bad' | 'warn' | 'review' | 'info'> = { round_missed: 'bad', sos: 'bad', round_partial: 'warn', incident: 'warn', wrong_qr: 'review', scan_review: 'review', phone_off: 'info', wake: 'warn' }
const ALERT_KIND: Record<string, string> = { round_missed: 'Missed patrol', round_partial: 'Partial patrol', wrong_qr: 'Wrong QR', scan_review: 'Suspicious', incident: 'Incident', sos: 'SOS', phone_off: 'Phone off', wake: 'Wake-up alarm' }

/**
 * Kit A1 (agency / supervisor) and C1 (client) live dashboard: one call, refreshed every 15 s by the page.
 * Clients get only their sites and no guard phone / face / review data (F1).
 */
export const dashboardRouter = Router()
dashboardRouter.use(authenticate, requirePermission('patrols.view'))

dashboardRouter.get('/', asyncHandler(async (req, res) => {
  const me = req.user!
  const client = me.role === 'client'
  const scope = siteScope(req)
  const sq = scope ? { siteId: { $in: scope.map((s) => new Types.ObjectId(s)) } } : {}
  const now = new Date()
  const today = localDate(now, DEFAULT_TZ)
  const monthStart = `${today.slice(0, 7)}-01`

  const [sites, duties, guards, rounds, monthRounds, openIncidents, sosActive, flagsOpen, alerts] = await Promise.all([
    Site.find({ status: 'active', ...(scope ? { _id: { $in: scope } } : {}) }, { name: 1, lat: 1, lng: 1, radiusM: 1 }).sort({ name: 1 }).lean(),
    Attendance.find({ ...sq, status: 'on_duty' }, { guardName: 1, siteId: 1, phone: 1, in: 1 }).lean(),
    client ? Promise.resolve(0) : User.countDocuments({ role: 'guard', status: 'active', ...(scope ? { siteIds: { $in: scope.map((s) => new Types.ObjectId(s)) } } : {}) }),
    // "tonight": rounds due in the last 14 h or the next 2 h (night shifts cross midnight)
    Round.find({ ...sq, status: { $ne: 'cancelled' }, dueAt: { $gte: new Date(now.getTime() - 14 * 3_600_000), $lte: new Date(now.getTime() + 2 * 3_600_000) } }).sort({ dueAt: -1 }).limit(300).lean(),
    Round.find({ ...sq, shiftDate: { $gte: addDays(monthStart, -100), $lte: today }, status: { $in: ENDED } }, { shiftDate: 1, status: 1 }).lean(),
    Incident.find({ ...sq, status: { $nin: ['resolved', 'closed'] } }).sort({ at: -1 }).limit(20).lean(),
    Sos.countDocuments({ ...sq, status: { $ne: 'resolved' } }),
    client ? Promise.resolve(0) : Flag.countDocuments({ ...sq, status: 'open' }),
    client ? Promise.resolve([]) : Alert.find({ ...sq, ackAt: { $exists: false } }).sort({ at: -1 }).limit(8).lean(),
  ])
  const siteName = new Map(sites.map((s) => [id(s._id), s.name]))
  const onDutyBySite = new Map<string, string[]>()
  for (const d of duties) onDutyBySite.set(id(d.siteId), [...(onDutyBySite.get(id(d.siteId)) ?? []), d.guardName ?? ''])
  const guardNames = new Map((await User.find({ _id: { $in: [...new Set(rounds.flatMap((r) => (r.guardIds ?? []).map(id)))] } }, { name: 1 }).lean()).map((u) => [id(u._id), u.name]))

  const ended = rounds.filter((r) => ENDED.includes(r.status))
  const patrols = rounds.map((r) => {
    const open = isOpen({ dueAt: r.dueAt, graceMin: r.graceMin ?? 0, maxMin: r.maxMin ?? 0 }, now)
    const who = (r.guardIds ?? []).map((g) => guardNames.get(id(g))).filter(Boolean)
    return {
      id: id(r._id), route: r.routeName ?? '', site: siteName.get(id(r.siteId)) ?? '', siteId: id(r.siteId), status: r.status, open, now: open || r.status === 'in_progress',
      guard: (who.length ? who : onDutyBySite.get(id(r.siteId)) ?? []).join(', ') || '—', window: `${hhmmLocal(r.dueAt)}–${hhmmLocal(r.endsAt)}`,
      done: (r.verified ?? []).length, total: (r.stops ?? []).length, flags: client ? 0 : (r.flags ?? []).length, dueAt: r.dueAt,
    }
  }).filter((p) => p.dueAt <= new Date(now.getTime() + 15 * 60_000) || p.open)

  const offline = client ? 0 : duties.filter((d) => d.phone?.alertAt || (d.phone?.seenAt && now.getTime() - d.phone.seenAt.getTime() > 30 * 60_000)).length
  const bySite = sites.map((s) => {
    const rs = ended.filter((r) => id(r.siteId) === id(s._id))
    const c = pct(rs.filter((r) => done(r.status)).length, rs.length)
    return { id: id(s._id), name: s.name, lat: s.lat, lng: s.lng, radiusM: s.radiusM, onDuty: (onDutyBySite.get(id(s._id)) ?? []).length, compliance: c }
  })
  const months = [0, 1, 2, 3].map((k) => {
    const [y, mo] = today.split('-').map(Number) as [number, number]
    const t = y * 12 + (mo - 1) - k
    const m = `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`
    const rs = monthRounds.filter((r) => r.shiftDate.startsWith(m))
    return { month: m, compliance: pct(rs.filter((r) => done(r.status)).length, rs.length) }
  }).reverse()

  res.json({
    ok: true, at: now, today,
    kpi: {
      onDuty: duties.length, guards: client ? null : guards, roundsDone: ended.filter((r) => done(r.status)).length, roundsEnded: ended.length, roundsTotal: rounds.length,
      inProgress: rounds.filter((r) => r.status === 'in_progress').length, missed: ended.filter((r) => r.status === 'missed').length,
      flags: client ? null : flagsOpen, incidentsOpen: openIncidents.length, sosActive, offline: client ? null : offline,
      monthCompliance: months[months.length - 1]?.compliance ?? null,
    },
    patrols,
    alerts: (alerts as Array<Record<string, any>>).map((a) => ({ id: id(a._id), kind: ALERT_KIND[a.kind] ?? a.kind, text: a.text, site: a.siteId ? siteName.get(id(a.siteId)) ?? '' : '', time: hhmmLocal(a.at), tone: ALERT_TONE[a.kind] ?? 'warn' })),
    sites: bySite,
    incidents: openIncidents.slice(0, 6).map((i) => ({ id: id(i._id), title: `${CATEGORY_LABEL[i.category as IncidentCategory] ?? i.category}${i.note ? ` — ${i.note.slice(0, 60)}` : ''}`, status: i.status, site: siteName.get(id(i.siteId)) ?? '', guard: i.guardName ?? '', time: `${localDate(i.at, DEFAULT_TZ) === today ? '' : `${localDate(i.at, DEFAULT_TZ).slice(5)} `}${hhmmLocal(i.at)}` })),
    months,
  })
}))
