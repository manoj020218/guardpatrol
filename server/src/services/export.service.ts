import ExcelJS from 'exceljs'
import { DAY_MARK, hours2dp, localParts } from '@jgp/shared'
import { Types } from 'mongoose'
import { Attendance } from '../models/Attendance'
import { Site } from '../models/Site'
import { User } from '../models/User'
import { DEFAULT_TZ, type GridRow } from './month.service'

const hhmm = (iso: string | null, tz: string) => (iso ? localParts(new Date(iso), tz).time : '')
const head = (ws: ExcelJS.Worksheet, cols: Array<{ header: string; key: string; width: number; text?: boolean }>) => {
  ws.columns = cols.map((c) => ({ header: c.header, key: c.key, width: c.width, ...(c.text ? { style: { numFmt: '@' } } : {}) }))
  ws.getRow(1).font = { bold: true }
  ws.views = [{ state: 'frozen', ySplit: 1 }]
}

/**
 * Payroll workbook (kit A6 "Excel for payroll"). Row 1 = headers on every sheet so it stays
 * machine-readable (EdgeFolio cloud xlsx layout, plus late / early / overtime columns).
 */
export async function payrollWorkbook(grid: { month: string; rows: GridRow[] }, siteNames: Map<string, string>, shiftNames: Map<string, string>): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Jenix Guard Patrol'
  const sum = wb.addWorksheet('Summary')
  head(sum, [
    { header: 'Employee ID', key: 'empId', width: 14, text: true }, { header: 'Name', key: 'name', width: 24 }, { header: 'Mobile', key: 'phone', width: 13, text: true },
    { header: 'Site', key: 'site', width: 26 }, { header: 'Shift', key: 'shift', width: 14 },
    { header: 'Present', key: 'present', width: 9 }, { header: 'Late days', key: 'late', width: 9 }, { header: 'Half days', key: 'half', width: 9 },
    { header: 'Absent', key: 'absent', width: 8 }, { header: 'Leave', key: 'leave', width: 7 }, { header: 'Weekly offs', key: 'wo', width: 11 },
    { header: 'Holidays', key: 'hol', width: 9 }, { header: 'No check-out', key: 'inc', width: 12 }, { header: 'Duty days', key: 'duty', width: 10 },
    { header: 'Net hours', key: 'net', width: 10 }, { header: 'Late minutes', key: 'lateMin', width: 12 }, { header: 'Early-leave days', key: 'earlyDays', width: 15 },
    { header: 'Early-leave minutes', key: 'earlyMin', width: 18 }, { header: 'OT hours', key: 'ot', width: 9 },
  ])
  const daily = wb.addWorksheet('Daily')
  head(daily, [
    { header: 'Employee ID', key: 'empId', width: 14, text: true }, { header: 'Name', key: 'name', width: 24 }, { header: 'Date', key: 'date', width: 12, text: true },
    { header: 'Status', key: 'status', width: 13 }, { header: 'Mark', key: 'mark', width: 6 },
    { header: 'Check-in', key: 'in', width: 9, text: true }, { header: 'Check-out', key: 'out', width: 10, text: true }, { header: 'Out next day', key: 'next', width: 12 },
    { header: 'Net hours', key: 'net', width: 10 }, { header: 'Late minutes', key: 'late', width: 12 }, { header: 'Early-leave minutes', key: 'early', width: 18 },
    { header: 'OT hours', key: 'ot', width: 9 }, { header: 'Worked on off day', key: 'off', width: 16 }, { header: 'Holiday', key: 'hol', width: 16 },
  ])
  for (const r of grid.rows) {
    const s = r.summary
    const empId = r.guard.empId ?? ''
    sum.addRow({
      empId, name: r.guard.name, phone: r.guard.phone ?? '', site: r.guard.siteIds.map((id) => siteNames.get(id) ?? '').filter(Boolean).join(', '), shift: shiftNames.get(r.shift.id) ?? r.shift.name,
      present: s.present, late: s.late, half: s.halfDays, absent: s.absent, leave: s.leave, wo: s.weeklyOffs, hol: s.holidays, inc: s.incomplete,
      duty: s.dutyDays, net: hours2dp(s.netMin), lateMin: s.lateMin, earlyDays: s.earlyDays, earlyMin: s.earlyMin, ot: hours2dp(s.otMin),
    })
    for (const d of r.days) {
      if (!d) continue
      const outDate = d.outAt ? localParts(new Date(d.outAt), DEFAULT_TZ).date : ''
      daily.addRow({
        empId, name: r.guard.name, date: d.date, status: DAY_MARK[d.status].label, mark: DAY_MARK[d.status].mark,
        in: hhmm(d.inAt, DEFAULT_TZ), out: hhmm(d.outAt, DEFAULT_TZ), next: outDate && outDate !== d.date ? 'Yes' : '',
        net: hours2dp(d.netMin), late: d.lateMin, early: d.earlyMin, ot: hours2dp(d.otMin), off: d.offDayWorked ? 'Yes' : '', hol: d.holidayName ?? '',
      })
    }
  }
  return Buffer.from(await wb.xlsx.writeBuffer())
}

/**
 * EdgeFolio for Windows import file: "ALOG" punch log (Attendance → Import → ALOG tab), all guards in
 * one file. Tab-separated, columns found by header name; In/Out carries the direction, so EdgeFolio
 * puts a 22:00 → 06:00 night duty on the start day itself. EnNo = Employee ID (else mobile): map it to
 * the EdgeFolio employee once in the staging screen.
 */
export async function edgefolioLog(month: string, from: string, to: string, siteIds: string[] | null): Promise<string> {
  const filter: Record<string, unknown> = { shiftDate: { $gte: from, $lte: to } }
  if (siteIds) filter.siteId = { $in: siteIds.map((s) => new Types.ObjectId(s)) }
  const duties = await Attendance.find(filter, { guardId: 1, siteId: 1, 'in.at': 1, 'out.at': 1 }).sort({ 'in.at': 1 }).lean()
  const guards = await User.find({ _id: { $in: [...new Set(duties.map((d) => String(d.guardId)))] } }, { name: 1, empId: 1, phone: 1 }).lean()
  const tzs = new Map((await Site.find({}, { timezone: 1 }).lean()).map((s) => [String(s._id), s.timezone || DEFAULT_TZ]))
  const g = new Map(guards.map((x) => [String(x._id), x]))
  const clean = (s: string) => s.replace(/[\t\r\n]+/g, ' ').trim()
  const stamp = (at: Date, tz: string) => { const p = localParts(at, tz); return `${p.date.replace(/-/g, '/')} ${p.time}:00` }
  const lines = ['No\tTMNo\tEnNo\tName\tIn/Out\tDateTime']
  let n = 0
  for (const d of duties) {
    const guard = g.get(String(d.guardId))
    if (!guard) continue
    const enNo = clean(guard.empId || guard.phone || String(guard._id))
    const tz = tzs.get(String(d.siteId)) ?? DEFAULT_TZ
    lines.push(`${++n}\t1\t${enNo}\t${clean(guard.name)}\tIn\t${stamp(d.in.at, tz)}`)
    if (d.out?.at) lines.push(`${++n}\t1\t${enNo}\t${clean(guard.name)}\tOut\t${stamp(d.out.at, tz)}`)
  }
  void month
  return `${lines.join('\r\n')}\r\n`
}
