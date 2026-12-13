import {
  DEFAULT_SHIFT, addDays, computeDay, daysOfMonth, instantOf, localDate, localParts, summarize,
  type DayResult, type MonthSummary, type ShiftRule,
} from '@jgp/shared'
import { Types } from 'mongoose'
import { Attendance } from '../models/Attendance'
import { DayLeave } from '../models/DayLeave'
import { Holiday } from '../models/Holiday'
import { Shift } from '../models/Shift'
import { Site } from '../models/Site'
import { Tenant, rulesOf } from '../models/Tenant'
import { User } from '../models/User'

export const DEFAULT_TZ = 'Asia/Kolkata'
export const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/

export type ShiftView = ShiftRule & { id: string; guards?: number }
export const shiftView = (s: Record<string, any>): ShiftView => ({
  id: String(s._id), name: s.name, start: s.start, end: s.end, breakMin: s.breakMin ?? 0, weeklyOff: [...(s.weeklyOff ?? [])], isDefault: Boolean(s.isDefault),
})

/** All shifts of the current agency; the first call creates the default shift (EdgeFolio lazy default). */
export async function loadShifts(): Promise<ShiftView[]> {
  let rows = await Shift.find({}).sort({ isDefault: -1, name: 1 }).lean()
  if (!rows.length) {
    try { await Shift.create(DEFAULT_SHIFT) } catch (e: any) { if (e?.code !== 11000) throw e }
    rows = await Shift.find({}).sort({ isDefault: -1, name: 1 }).lean()
  }
  return rows.map(shiftView)
}
export const resolveShift = (shifts: ShiftView[], shiftId?: unknown): ShiftView =>
  (shiftId ? shifts.find((s) => s.id === String(shiftId)) : null) ?? shifts.find((s) => s.isDefault) ?? shifts[0] ?? { ...DEFAULT_SHIFT, id: '' }

export type GridRow = {
  guard: { id: string; name: string; empId: string | null; phone: string | null; siteIds: string[]; status: string }
  shift: { id: string; name: string }
  days: Array<DayResult | null> // one per day of the month; null = future
  summary: MonthSummary
}

/**
 * Monthly grid for guards of the given sites (null = all). A guard is listed when active or when
 * they have any duty that month (a guard disabled mid-month still gets paid).
 */
export async function monthGrid(tenantId: string, month: string, siteIds: string[] | null): Promise<{ month: string; dates: string[]; today: string; rows: GridRow[] }> {
  const dates = daysOfMonth(month)
  const from = dates[0]!
  const to = dates[dates.length - 1]!
  const tenant = await Tenant.findById(tenantId, { settings: 1 }).lean()
  const rules = rulesOf(tenant)
  const today = localDate(new Date(), DEFAULT_TZ)
  const siteFilter = siteIds ? { $in: siteIds.map((s) => new Types.ObjectId(s)) } : undefined

  const duties = await Attendance.find({ shiftDate: { $gte: from, $lte: to }, ...(siteFilter ? { siteId: siteFilter } : {}) }, { guardId: 1, shiftDate: 1, 'in.at': 1, 'out.at': 1, siteId: 1 }).lean()
  const withDuty = [...new Set(duties.map((d) => String(d.guardId)))]
  const guards = await User.find({
    role: 'guard',
    $or: [{ status: 'active', ...(siteFilter ? { siteIds: siteFilter } : {}) }, { _id: { $in: withDuty } }],
  }, { name: 1, empId: 1, phone: 1, siteIds: 1, status: 1, shiftId: 1 }).sort({ name: 1 }).limit(5000).lean()
  const [shifts, holidays, leaves, sites] = await Promise.all([
    loadShifts(),
    Holiday.find({ date: { $gte: from, $lte: to } }).lean(),
    DayLeave.find({ date: { $gte: from, $lte: to }, guardId: { $in: guards.map((g) => g._id) } }).lean(),
    Site.find({}, { timezone: 1 }).lean(),
  ])
  const tzOf = new Map(sites.map((s) => [String(s._id), s.timezone || DEFAULT_TZ]))
  const hol = new Map(holidays.map((h) => [h.date, h.name]))
  const leaveSet = new Set(leaves.map((l) => `${l.guardId}|${l.date}`))
  const byGuardDay = new Map<string, Array<{ inAt: Date; outAt: Date | null }>>()
  for (const d of duties) {
    const k = `${d.guardId}|${d.shiftDate}`
    const list = byGuardDay.get(k) ?? []
    list.push({ inAt: d.in.at, outAt: d.out?.at ?? null })
    byGuardDay.set(k, list)
  }

  const rows: GridRow[] = guards.map((g) => {
    const shift = resolveShift(shifts, g.shiftId)
    const tz = tzOf.get(String(g.siteIds?.[0] ?? '')) ?? DEFAULT_TZ
    const days = dates.map((date) => computeDay({ date, duties: byGuardDay.get(`${g._id}|${date}`) ?? [], shift, rules, timeZone: tz, holidayName: hol.get(date) ?? null, leave: leaveSet.has(`${g._id}|${date}`), today }))
    return {
      guard: { id: String(g._id), name: g.name, empId: g.empId ?? null, phone: g.phone ?? null, siteIds: (g.siteIds ?? []).map(String), status: g.status },
      shift: { id: shift.id, name: shift.name },
      days,
      summary: summarize(days.filter((d): d is DayResult => d !== null)),
    }
  })
  return { month, dates, today, rows }
}

/** Real instants for a correction's local times; an out time earlier than the in time is the next day. */
export function correctionInstants(date: string, inTime: string | null | undefined, outTime: string | null | undefined, tz: string, existingIn?: Date) {
  const inAt = inTime ? instantOf(date, inTime, tz) : existingIn ?? null
  let outAt = outTime ? instantOf(date, outTime, tz) : null
  if (outAt && inAt && outAt.getTime() <= inAt.getTime()) outAt = instantOf(addDays(date, 1), outTime!, tz)
  return { inAt, outAt }
}

export const hhmmLocal = (at: Date | null | undefined, tz = DEFAULT_TZ) => (at ? localParts(at, tz).time : '')
