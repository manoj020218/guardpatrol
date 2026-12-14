import { Router } from 'express'
import { z } from 'zod'
import { ReportSchedule } from '../models/ReportSchedule'
import { Site } from '../models/Site'
import { duePeriod, sendSchedule } from '../reports/schedule'
import { mailReady } from '../services/mail.service'
import { validateBody } from '../middleware/validate'
import { REPORTS } from '../reports/defs'
import { brandOf, runReport, type Format } from '../reports/run'
import { authenticate, requirePermission } from '../middleware/auth'
import { audit } from '../services/audit.service'
import { assertSiteAccess, siteScope } from '../services/siteAccess'
import { asyncHandler } from '../utils/asyncHandler'
import { AppError } from '../utils/AppError'

/* Reports (kit A9): 15 reports, on screen + PDF / Excel / CSV. Clients get only their sites' patrol reports (F1). */
export const reportsRouter = Router()
reportsRouter.use(authenticate, requirePermission('reports.view'))

reportsRouter.get('/', asyncHandler(async (req, res) => {
  const client = req.user!.role === 'client'
  res.json({ ok: true, reports: REPORTS.filter((r) => !client || r.client).map((r) => ({ key: r.key, title: r.title, period: r.period })) })
}))

reportsRouter.get('/:key', asyncHandler(async (req, res) => {
  const me = req.user!
  const key = String(req.params.key)
  const def = REPORTS.find((r) => r.key === key)
  if (!def || (me.role === 'client' && !def.client)) throw AppError.notFound('Report')
  const format = (['json', 'csv', 'xlsx', 'pdf'].includes(String(req.query.format)) ? req.query.format : 'json') as Format
  const siteId = typeof req.query.siteId === 'string' && req.query.siteId ? req.query.siteId : null
  if (siteId) { if (!/^[a-f\d]{24}$/i.test(siteId)) throw AppError.badRequest('Bad site', 'VALIDATION'); assertSiteAccess(req, siteId); await ownSite(siteId) }
  const scope = siteScope(req)
  const r = await runReport(me.tenantId, key, { from: String(req.query.from ?? ''), to: typeof req.query.to === 'string' && req.query.to ? req.query.to : undefined, siteIds: siteId ? [siteId] : scope, format })
  if (!r.file) {
    const b = await brandOf(me.tenantId)
    return void res.json({ ok: true, key, title: def.title, period: r.period, meta: r.meta, report: r.data, brand: { agency: b.agency, contactLine: b.contactLine, color: b.color, logo: b.logo ? b.logo.toString('base64') : null } })
  }
  await audit(req, { tenantId: me.tenantId, action: 'report.downloaded', targetType: 'report', targetId: key, actorLabel: me.name, meta: { format, ...r.period, siteId } })
  res.setHeader('Content-Type', r.file.type)
  res.setHeader('Content-Disposition', `attachment; filename="${r.file.name}"`)
  res.send(r.file.body)
}))

/** The site must belong to the caller's agency (tenant-scoped lookup). */
async function ownSite(siteId: string) {
  if (!(await Site.exists({ _id: siteId }))) throw AppError.notFound('Site')
}

/* Scheduled report emails (agency admin). */
export const schedulesRouter = Router()
schedulesRouter.use(authenticate, requirePermission('tenant.manage'))
schedulesRouter.param('id', (_req, _res, next, v: string) => next(/^[a-f\d]{24}$/i.test(v) ? undefined : AppError.notFound('Schedule')))

const scheduleView = (s: Record<string, any>) => ({
  id: String(s._id), reportKey: s.reportKey, siteId: s.siteId ? String(s.siteId) : null, recipients: s.recipients, frequency: s.frequency, weekday: s.weekday, hour: s.hour,
  active: s.active, lastSentAt: s.lastSentAt ?? null, lastError: s.lastError ?? null, createdByName: s.createdByName ?? null,
})
const scheduleBody = z.object({
  reportKey: z.string().refine((k) => REPORTS.some((r) => r.key === k && r.period !== 'day'), 'Pick a weekly or monthly report'),
  siteId: z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(),
  recipients: z.array(z.string().trim().toLowerCase().email()).min(1).max(10),
  frequency: z.enum(['weekly', 'monthly']),
  weekday: z.number().int().min(0).max(6).default(1),
  hour: z.number().int().min(0).max(23).default(8),
  active: z.boolean().default(true),
}).strict()

schedulesRouter.get('/', asyncHandler(async (_req, res) => {
  res.json({ ok: true, mailReady: mailReady(), schedules: (await ReportSchedule.find({}).sort({ createdAt: -1 }).lean()).map(scheduleView) })
}))

schedulesRouter.post('/', validateBody(scheduleBody), asyncHandler(async (req, res) => {
  const b = req.body as z.infer<typeof scheduleBody>
  const def = REPORTS.find((r) => r.key === b.reportKey)!
  if (await ReportSchedule.countDocuments({}) >= 50) throw AppError.conflict('At most 50 scheduled reports', 'LIMIT')
  if (b.siteId) await ownSite(b.siteId)
  const s = await ReportSchedule.create({ ...b, frequency: def.period === 'month' ? 'monthly' : b.frequency, siteId: b.siteId ?? undefined, createdByName: req.user!.name })
  await audit(req, { tenantId: req.user!.tenantId, action: 'report.scheduled', targetType: 'report', targetId: b.reportKey, actorLabel: req.user!.name, meta: { recipients: b.recipients, frequency: s.frequency } })
  res.status(201).json({ ok: true, schedule: scheduleView(s.toObject()) })
}))

schedulesRouter.patch('/:id', validateBody(z.object({ active: z.boolean() }).strict()), asyncHandler(async (req, res) => {
  const s = await ReportSchedule.findByIdAndUpdate(req.params.id, { $set: { active: req.body.active } }, { new: true }).lean()
  if (!s) throw AppError.notFound('Schedule')
  res.json({ ok: true, schedule: scheduleView(s) })
}))

schedulesRouter.delete('/:id', asyncHandler(async (req, res) => {
  const s = await ReportSchedule.findByIdAndDelete(req.params.id).lean()
  if (!s) throw AppError.notFound('Schedule')
  await audit(req, { tenantId: req.user!.tenantId, action: 'report.unscheduled', targetType: 'report', targetId: s.reportKey, actorLabel: req.user!.name })
  res.json({ ok: true })
}))

/** Send the last period now (to try the email). */
schedulesRouter.post('/:id/send', asyncHandler(async (req, res) => {
  const s = await ReportSchedule.findById(req.params.id).lean()
  if (!s) throw AppError.notFound('Schedule')
  const p = duePeriod({ ...s, lastPeriod: null, hour: 0 }, new Date())!
  const r = await sendSchedule(s, p)
  if (!r.ok) throw new AppError(502, 'MAIL_FAILED', r.error)
  res.json({ ok: true })
}))
