import { wakeGuard } from './dutyWatch.routes'
import { Router } from 'express'
import { z } from 'zod'
import { randomUUID } from 'node:crypto'
import { localDate } from '@jgp/shared'
import { Attendance } from '../models/Attendance'
import { Site } from '../models/Site'
import { User } from '../models/User'
import { authenticate, requirePermission } from '../middleware/auth'
import { validateBody } from '../middleware/validate'
import { audit } from '../services/audit.service'
import { attendanceView } from '../services/duty.service'
import { assertSiteAccess, siteScope } from '../services/siteAccess'
import { asyncHandler } from '../utils/asyncHandler'
import { AppError } from '../utils/AppError'
import { objectId } from '../utils/zod'
import { daysOfMonth } from '@jgp/shared'
import { Correction } from '../models/Correction'
import { DayLeave } from '../models/DayLeave'
import { Shift } from '../models/Shift'
import { correctionView } from '../services/correction.service'
import { edgefolioLog, payrollWorkbook } from '../services/export.service'
import { MONTH_RE, monthGrid } from '../services/month.service'

/** Supervisors / admins. Not subscription-gated: duty records must keep flowing. */
export const attendanceRouter = Router()
attendanceRouter.use(authenticate)

/** Duties of one day (default today, IST), optionally one site. */
attendanceRouter.get('/', requirePermission('attendance.view'), asyncHandler(async (req, res) => {
  const date = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date) ? req.query.date : localDate(new Date())
  const filter: Record<string, unknown> = { shiftDate: date }
  const scope = siteScope(req)
  if (typeof req.query.siteId === 'string') { assertSiteAccess(req, req.query.siteId); filter.siteId = req.query.siteId }
  else if (scope) filter.siteId = { $in: scope }
  const list = await Attendance.find(filter).sort({ 'in.at': 1 }).limit(2000).lean()
  res.json({ ok: true, date, duties: list.map(attendanceView) })
}))

/** Guards of the caller's sites with their duty right now (supervisor roster + manual check-in). */
attendanceRouter.get('/roster', requirePermission('attendance.view'), asyncHandler(async (req, res) => {
  const scope = siteScope(req)
  const guards = await User.find({ role: 'guard', status: 'active', ...(scope ? { siteIds: { $in: scope } } : {}) }, { name: 1, empId: 1, phone: 1, siteIds: 1 }).sort({ name: 1 }).limit(2000).lean()
  const open = await Attendance.find({ status: 'on_duty', guardId: { $in: guards.map((g) => g._id) } }).lean()
  const byGuard = new Map(open.map((a) => [String(a.guardId), a]))
  res.json({ ok: true, guards: guards.map((g) => { const a = byGuard.get(String(g._id)); return { id: String(g._id), name: g.name, empId: g.empId ?? null, phone: g.phone ?? null, siteIds: (g.siteIds ?? []).map(String), duty: a ? attendanceView(a) : null } }) })
}))

const manualBody = z.object({
  guardId: objectId,
  kind: z.enum(['in', 'out']),
  siteId: objectId.optional(),
  reason: z.enum(['injury', 'poor_light', 'camera_fault', 'phone_lost', 'other']),
  note: z.string().trim().max(300).optional(),
})

/** Supervisor fallback (spec C4). Recorded as "Manual — supervisor", never as face-verified. */
attendanceRouter.post('/manual', requirePermission('attendance.manage'), validateBody(manualBody), asyncHandler(async (req, res) => {
  const b = req.body as z.infer<typeof manualBody>
  const me = req.user!
  if (b.reason === 'other' && !b.note) throw AppError.badRequest('Write the reason', 'NOTE_REQUIRED')
  const guard = await User.findById(b.guardId).lean()
  if (!guard || guard.role !== 'guard') throw AppError.notFound('Guard')
  const now = new Date()
  const punch = { at: now, receivedAt: now, clientEventId: randomUUID(), method: 'manual' as const, offline: false, flags: [], manualBy: me.id, manualByName: me.name, manualReason: b.reason, note: b.note }
  const open = await Attendance.findOne({ guardId: b.guardId, status: 'on_duty' })
  if (b.kind === 'in') {
    if (open) throw AppError.conflict('Guard is already on duty', 'ALREADY_ON_DUTY')
    const siteId = b.siteId ?? String(guard.siteIds[0] ?? '')
    if (!siteId || !guard.siteIds.map(String).includes(siteId)) throw AppError.conflict('Guard has no site assigned', 'NO_SITE')
    assertSiteAccess(req, siteId)
    const site = await Site.findById(siteId, { timezone: 1 }).lean()
    if (!site) throw AppError.notFound('Site')
    const a = await Attendance.create({ guardId: guard._id, guardName: guard.name, siteId, shiftDate: localDate(now, site.timezone), in: punch })
    await audit(req, { tenantId: me.tenantId, action: 'duty.manual_checkin', targetType: 'attendance', targetId: String(a._id), meta: { guardId: b.guardId, reason: b.reason } })
    return res.status(201).json({ ok: true, attendance: attendanceView(a.toObject()) })
  }
  if (!open) throw AppError.conflict('Guard is not on duty', 'NOT_ON_DUTY')
  assertSiteAccess(req, String(open.siteId))
  open.out = punch as never
  open.status = 'completed'
  open.workedMin = Math.max(0, Math.round((now.getTime() - open.in.at.getTime()) / 60_000))
  await open.save()
  await audit(req, { tenantId: me.tenantId, action: 'duty.manual_checkout', targetType: 'attendance', targetId: String(open._id), meta: { guardId: b.guardId, reason: b.reason } })
  return res.json({ ok: true, attendance: attendanceView(open.toObject()) })
}))

/** Month + site filter from the query, limited to the caller's sites. */
function monthQuery(req: import('express').Request): { month: string; sites: string[] | null } {
  const month = typeof req.query.month === 'string' && MONTH_RE.test(req.query.month) ? req.query.month : localDate(new Date()).slice(0, 7)
  const scope = siteScope(req)
  if (typeof req.query.siteId === 'string' && req.query.siteId) {
    assertSiteAccess(req, req.query.siteId)
    return { month, sites: [req.query.siteId] }
  }
  return { month, sites: scope }
}

/** Monthly grid (kit A6): one row per guard, one mark per day, totals. */
/** Ring an on-duty guard's phone at full volume (asleep / not answering). */
attendanceRouter.post('/:id/wake', requirePermission('attendance.manage'), asyncHandler(async (req, res) => {
  if (!/^[a-f\d]{24}$/i.test(String(req.params.id))) throw AppError.notFound('Duty')
  res.json({ ok: true, duty: attendanceView(await wakeGuard(req, String(req.params.id))) })
}))

attendanceRouter.get('/month', requirePermission('attendance.view'), asyncHandler(async (req, res) => {
  const { month, sites } = monthQuery(req)
  const grid = await monthGrid(req.user!.tenantId, month, sites)
  res.json({ ok: true, ...grid })
}))

/** One guard-day: duties, leave mark and correction requests (grid cell drawer). */
attendanceRouter.get('/guard-day', requirePermission('attendance.view'), asyncHandler(async (req, res) => {
  const guardId = String(req.query.guardId ?? '')
  const date = String(req.query.date ?? '')
  if (!objectId.safeParse(guardId).success || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw AppError.badRequest('guardId and date are needed', 'VALIDATION')
  const guard = await User.findById(guardId, { name: 1, role: 1, siteIds: 1 }).lean()
  if (!guard || guard.role !== 'guard') throw AppError.notFound('Guard')
  const scope = siteScope(req)
  if (scope && !(guard.siteIds ?? []).some((s) => scope.includes(String(s)))) throw AppError.forbidden('Not your guard')
  const [duties, leave, corrections] = await Promise.all([
    Attendance.find({ guardId, shiftDate: date }).sort({ 'in.at': 1 }).lean(),
    DayLeave.findOne({ guardId, date }).lean(),
    Correction.find({ guardId, date }).sort({ createdAt: -1 }).lean(),
  ])
  res.json({ ok: true, date, guard: { id: guardId, name: guard.name, siteIds: (guard.siteIds ?? []).map(String) }, duties: duties.map((d) => ({ ...attendanceView(d), correctedFrom: d.correctedFrom?.inAt ? d.correctedFrom : null })), leave: Boolean(leave), corrections: corrections.map(correctionView) })
}))

/** Payroll workbook (Summary + Daily). */
attendanceRouter.get('/export.xlsx', requirePermission('attendance.view'), asyncHandler(async (req, res) => {
  const { month, sites } = monthQuery(req)
  const grid = await monthGrid(req.user!.tenantId, month, sites)
  const [siteRows, shiftRows] = await Promise.all([Site.find({}, { name: 1 }).lean(), Shift.find({}, { name: 1 }).lean()])
  const buf = await payrollWorkbook(grid, new Map(siteRows.map((s) => [String(s._id), s.name])), new Map(shiftRows.map((s) => [String(s._id), s.name])))
  await audit(req, { tenantId: req.user!.tenantId, action: 'attendance.exported', meta: { month, format: 'xlsx', sites } })
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  res.setHeader('Content-Disposition', `attachment; filename="guard-attendance-${month}.xlsx"`)
  res.send(buf)
}))

/** EdgeFolio for Windows import file (ALOG punch log). */
attendanceRouter.get('/export-edgefolio.txt', requirePermission('attendance.view'), asyncHandler(async (req, res) => {
  const { month, sites } = monthQuery(req)
  const days = daysOfMonth(month)
  const text = await edgefolioLog(month, days[0]!, days[days.length - 1]!, sites)
  await audit(req, { tenantId: req.user!.tenantId, action: 'attendance.exported', meta: { month, format: 'edgefolio', sites } })
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="AGL_guardpatrol_${month}.txt"`)
  res.send(text)
}))
