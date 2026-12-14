import { addDays, daysOfMonth } from '@jgp/shared'
import { Site } from '../models/Site'
import { Tenant } from '../models/Tenant'
import { DEFAULT_TZ } from '../services/month.service'
import { AppError } from '../utils/AppError'
import { reportByKey, type ReportData, type ReportDef } from './defs'
import { toCsv, toPdf, toXlsx, type Brand, type Meta } from './render'

export type Format = 'json' | 'csv' | 'xlsx' | 'pdf'
const DATE = /^\d{4}-\d{2}-\d{2}$/
const MAX_DAYS = 92

/** Period of a report: a day, the month of `from`, or from–to (max 92 days). */
export function periodOf(def: ReportDef, from: string, to?: string): { from: string; to: string } {
  if (!DATE.test(from) || (to && !DATE.test(to))) throw AppError.badRequest('Dates must be YYYY-MM-DD', 'VALIDATION')
  if (def.period === 'day') return { from, to: from }
  if (def.period === 'month') { const days = daysOfMonth(from.slice(0, 7)); return { from: days[0]!, to: days[days.length - 1]! } }
  const end = to ?? from
  if (end < from) throw AppError.badRequest('"To" is before "from"', 'VALIDATION')
  if (end > addDays(from, MAX_DAYS)) throw AppError.badRequest(`At most ${MAX_DAYS} days per report`, 'RANGE_TOO_LONG')
  return { from, to: end }
}

const fmtDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

export async function brandOf(tenantId: string): Promise<Brand> {
  const t = await Tenant.findById(tenantId, { name: 1, branding: 1 }).lean()
  const b = (t?.branding ?? {}) as { color?: string; contactLine?: string; reportHeader?: string; logo?: string }
  return { agency: b.reportHeader || t?.name || 'Agency', contactLine: b.contactLine ?? null, color: b.color ?? null, logo: b.logo ? Buffer.from(b.logo, 'base64') : null }
}

/** Run one report inside the current tenant and render it. siteIds = what the reader may see (null = all). */
export async function runReport(tenantId: string, key: string, q: { from: string; to?: string; siteIds: string[] | null; format: Format }) {
  const def = reportByKey(key)
  if (!def) throw AppError.notFound('Report')
  const p = periodOf(def, q.from, q.to)
  const data: ReportData = await def.run({ tenantId, from: p.from, to: p.to, siteIds: q.siteIds, tz: DEFAULT_TZ })
  const site = q.siteIds?.length === 1 ? (await Site.findById(q.siteIds[0], { name: 1 }).lean())?.name ?? null : null
  const meta: Meta = {
    period: p.from === p.to ? fmtDate(p.from) : `${fmtDate(p.from)} – ${fmtDate(p.to)}`,
    generated: new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: DEFAULT_TZ }),
    site,
  }
  const base = `${def.key}-${p.from}${p.to !== p.from ? `_${p.to}` : ''}`
  if (q.format === 'json') return { def, period: p, meta, data, file: null }
  const brand = await brandOf(tenantId)
  const body = q.format === 'csv' ? toCsv(data) : q.format === 'xlsx' ? await toXlsx(data, brand, meta) : await toPdf(data, brand, meta)
  const type = { csv: 'text/csv; charset=utf-8', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pdf: 'application/pdf' }[q.format]
  return { def, period: p, meta, data, file: { name: `${base}.${q.format}`, type, body } }
}
