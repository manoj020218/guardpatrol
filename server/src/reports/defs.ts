import { Types } from 'mongoose'
import { addDays, hhmmOf, instantOf, REASON } from '@jgp/shared'
import { Alert } from '../models/Alert'
import { Attendance } from '../models/Attendance'
import { Flag } from '../models/Flag'
import { Incident } from '../models/Incident'
import { Round } from '../models/Round'
import { Scan } from '../models/Scan'
import { Handover, Sos } from '../models/Sos'
import { Site } from '../models/Site'
import { User } from '../models/User'
import { DEFAULT_TZ, hhmmLocal, monthGrid } from '../services/month.service'

/**
 * The 15 reports of kit A9. Each returns plain rows; the same data is shown on screen and written
 * as CSV, Excel and PDF (render.ts). Runs inside the tenant; ctx.siteIds = sites the reader may see.
 */
export type Cell = string | number | null
export type Col = { key: string; label: string; align?: 'right'; width?: number }
export type ReportData = { title: string; summary: Array<[string, Cell]>; columns: Col[]; rows: Array<Record<string, Cell>>; note?: string }
export type Ctx = { tenantId: string; from: string; to: string; siteIds: string[] | null; tz: string }
export type ReportDef = { key: string; title: string; period: 'day' | 'month' | 'range'; client: boolean; run: (c: Ctx) => Promise<ReportData> }

const id = (x: unknown) => String(x)
const oid = (s: string) => new Types.ObjectId(s)
const sitesQ = (c: Ctx) => (c.siteIds ? { siteId: { $in: c.siteIds.map(oid) } } : {})
const span = (c: Ctx) => ({ $gte: instantOf(c.from, '00:00', c.tz), $lt: instantOf(addDays(c.to, 1), '00:00', c.tz) })
const dateOf = (d: Date | null | undefined, tz = DEFAULT_TZ) => (d ? d.toLocaleDateString('en-CA', { timeZone: tz }) : '')
const dt = (d: Date | null | undefined, tz = DEFAULT_TZ) => (d ? `${dateOf(d, tz)} ${hhmmLocal(d, tz)}` : '')
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)
const hm = (min: number | null | undefined) => (min == null ? '' : hhmmOf(Math.max(0, Math.round(min))))
async function siteNames(c: Ctx) {
  const s = await Site.find(c.siteIds ? { _id: { $in: c.siteIds.map(oid) } } : {}, { name: 1 }).lean()
  return new Map(s.map((x) => [id(x._id), x.name]))
}
/** A round that is over (or done) counts for compliance; future / open ones do not. */
const ENDED = ['completed', 'late', 'partial', 'missed']
const isDone = (s: string) => s === 'completed' || s === 'late'

async function endedRounds(c: Ctx) {
  return Round.find({ ...sitesQ(c), shiftDate: { $gte: c.from, $lte: c.to }, status: { $in: ENDED } }).sort({ dueAt: 1 }).lean()
}

async function monthRows(c: Ctx) {
  const grid = await monthGrid(c.tenantId, c.from.slice(0, 7), c.siteIds)
  return grid
}

export const REPORTS: ReportDef[] = [
  {
    key: 'daily_attendance', title: 'Daily attendance', period: 'day', client: true,
    async run(c) {
      const names = await siteNames(c)
      const list = await Attendance.find({ ...sitesQ(c), shiftDate: c.from }).sort({ 'in.at': 1 }).lean()
      const rows = list.map((a) => ({
        guard: a.guardName ?? '', site: names.get(id(a.siteId)) ?? '', in: hhmmLocal(a.in.at, c.tz), out: a.out ? hhmmLocal(a.out.at, c.tz) : 'on duty',
        worked: hm(a.workedMin), method: a.in.method === 'manual' ? `manual (${a.in.manualByName ?? ''})` : `face ${a.in.faceScore ?? ''} %`,
        notes: [...(a.in.flags ?? []), ...(a.out?.flags ?? []), ...(a.in.offline || a.out?.offline ? ['offline-synced'] : [])].join(', '),
      }))
      return {
        title: 'Daily attendance', summary: [['Duties', list.length], ['Still on duty', list.filter((a) => a.status === 'on_duty').length], ['Manual punches', list.filter((a) => a.in.method === 'manual' || a.out?.method === 'manual').length], ['With flags', rows.filter((r) => r.notes).length]],
        columns: [{ key: 'guard', label: 'Guard' }, { key: 'site', label: 'Site' }, { key: 'in', label: 'In' }, { key: 'out', label: 'Out' }, { key: 'worked', label: 'Worked', align: 'right' }, { key: 'method', label: 'Check-in' }, { key: 'notes', label: 'Notes' }],
        rows,
      }
    },
  },
  {
    key: 'monthly_attendance', title: 'Monthly attendance', period: 'month', client: false,
    async run(c) {
      const g = await monthRows(c)
      const rows = g.rows.map((r) => ({ guard: r.guard.name, emp: r.guard.empId ?? '', shift: r.shift.name, present: r.summary.present, late: r.summary.late, half: r.summary.halfDays, absent: r.summary.absent, leave: r.summary.leave, off: r.summary.weeklyOffs, hol: r.summary.holidays, days: r.summary.dutyDays }))
      return {
        title: `Monthly attendance · ${c.from.slice(0, 7)}`, summary: [['Guards', rows.length], ['Duty days', rows.reduce((a, r) => a + r.days, 0)], ['Absent days', rows.reduce((a, r) => a + r.absent, 0)], ['Late days', rows.reduce((a, r) => a + r.late, 0)]],
        columns: [{ key: 'guard', label: 'Guard' }, { key: 'emp', label: 'Emp ID' }, { key: 'shift', label: 'Shift' }, { key: 'present', label: 'Present', align: 'right' }, { key: 'late', label: 'Late', align: 'right' }, { key: 'half', label: 'Half day', align: 'right' }, { key: 'absent', label: 'Absent', align: 'right' }, { key: 'leave', label: 'Leave', align: 'right' }, { key: 'off', label: 'Week off', align: 'right' }, { key: 'hol', label: 'Holiday', align: 'right' }, { key: 'days', label: 'Duty days', align: 'right' }],
        rows,
      }
    },
  },
  {
    key: 'duty_hours', title: 'Guard duty hours & overtime', period: 'month', client: false,
    async run(c) {
      const g = await monthRows(c)
      const rows = g.rows.map((r) => ({ guard: r.guard.name, emp: r.guard.empId ?? '', days: r.summary.dutyDays, net: hm(r.summary.netMin), ot: hm(r.summary.otMin), lateMin: r.summary.lateMin, early: r.summary.earlyDays, earlyMin: r.summary.earlyMin }))
      const net = g.rows.reduce((a, r) => a + r.summary.netMin, 0)
      const ot = g.rows.reduce((a, r) => a + r.summary.otMin, 0)
      return {
        title: `Duty hours & overtime · ${c.from.slice(0, 7)}`, summary: [['Guards', rows.length], ['Total hours', hm(net)], ['Overtime', hm(ot)]],
        columns: [{ key: 'guard', label: 'Guard' }, { key: 'emp', label: 'Emp ID' }, { key: 'days', label: 'Duty days', align: 'right' }, { key: 'net', label: 'Hours', align: 'right' }, { key: 'ot', label: 'Overtime', align: 'right' }, { key: 'lateMin', label: 'Late min', align: 'right' }, { key: 'early', label: 'Early-out days', align: 'right' }, { key: 'earlyMin', label: 'Early min', align: 'right' }],
        rows,
      }
    },
  },
  {
    key: 'site_patrol', title: 'Site-wise patrol', period: 'range', client: true,
    async run(c) {
      const rounds = await endedRounds(c)
      const scans = await Scan.find({ ...sitesQ(c), at: span(c) }, { at: 1, result: 1, offline: 1, flags: 1 }).lean()
      const byDate = new Map<string, { total: number; done: number; missed: number; verified: number; exceptions: number; offline: number }>()
      const get = (d: string) => byDate.get(d) ?? byDate.set(d, { total: 0, done: 0, missed: 0, verified: 0, exceptions: 0, offline: 0 }).get(d)!
      for (const r of rounds) { const x = get(r.shiftDate); x.total++; if (isDone(r.status)) x.done++; if (r.status === 'missed') x.missed++ }
      for (const s of scans) { const x = get(dateOf(s.at, c.tz)); if (s.result === 'verified') x.verified++; else x.exceptions++; if (s.offline) x.offline++ }
      const rows = [...byDate.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([d, x]) => ({ date: d, rounds: `${x.done} / ${x.total}`, missed: x.missed, verified: x.verified, exceptions: x.exceptions, offline: x.offline }))
      const done = rounds.filter((r) => isDone(r.status)).length
      return {
        title: 'Site patrol report', summary: [['Rounds scheduled', rounds.length], ['Completed', done], ['Missed', rounds.filter((r) => r.status === 'missed').length], ['Compliance', `${pct(done, rounds.length)}%`]],
        columns: [{ key: 'date', label: 'Date' }, { key: 'rounds', label: 'Rounds done' }, { key: 'missed', label: 'Missed', align: 'right' }, { key: 'verified', label: 'Verified scans', align: 'right' }, { key: 'exceptions', label: 'Exceptions', align: 'right' }, { key: 'offline', label: 'Offline-synced', align: 'right' }],
        rows,
        note: 'Verified = QR + GPS inside radius (+ face where required). Exceptions and offline-synced records are counted separately. Rounds still open are not counted.',
      }
    },
  },
  {
    key: 'guard_patrol', title: 'Guard-wise patrol', period: 'range', client: false,
    async run(c) {
      const scans = await Scan.find({ ...sitesQ(c), at: span(c) }, { guardId: 1, guardName: 1, result: 1, flags: 1, roundId: 1, offline: 1 }).lean()
      const by = new Map<string, { name: string; verified: number; review: number; refused: number; flagged: number; rounds: Set<string>; offline: number }>()
      for (const s of scans) {
        const k = id(s.guardId)
        const x = by.get(k) ?? by.set(k, { name: s.guardName ?? '', verified: 0, review: 0, refused: 0, flagged: 0, rounds: new Set(), offline: 0 }).get(k)!
        if (s.result === 'verified') x.verified++; else if (s.result === 'review') x.review++; else x.refused++
        if ((s.flags ?? []).some((f) => f !== 'INDOOR_GPS_SKIPPED' && f !== 'NOT_IN_ROUND')) x.flagged++
        if (s.roundId) x.rounds.add(id(s.roundId))
        if (s.offline) x.offline++
      }
      const rows = [...by.values()].sort((a, b) => a.name.localeCompare(b.name)).map((x) => ({ guard: x.name, rounds: x.rounds.size, verified: x.verified, review: x.review, refused: x.refused, flagged: x.flagged, offline: x.offline }))
      return {
        title: 'Guard-wise patrol', summary: [['Guards', rows.length], ['Verified scans', rows.reduce((a, r) => a + r.verified, 0)], ['Saved for review', rows.reduce((a, r) => a + r.review, 0)], ['Refused', rows.reduce((a, r) => a + r.refused, 0)]],
        columns: [{ key: 'guard', label: 'Guard' }, { key: 'rounds', label: 'Rounds', align: 'right' }, { key: 'verified', label: 'Verified', align: 'right' }, { key: 'review', label: 'For review', align: 'right' }, { key: 'refused', label: 'Refused', align: 'right' }, { key: 'flagged', label: 'With flags', align: 'right' }, { key: 'offline', label: 'Offline-synced', align: 'right' }],
        rows,
      }
    },
  },
  {
    key: 'checkpoint', title: 'Checkpoint-wise', period: 'range', client: true,
    async run(c) {
      const names = await siteNames(c)
      const rounds = await endedRounds(c)
      const by = new Map<string, { code: string; name: string; site: string; expected: number; scanned: number }>()
      for (const r of rounds) {
        const done = new Set((r.verified ?? []).map(id))
        for (const s of r.stops ?? []) {
          const k = id(s.checkpointId)
          const x = by.get(k) ?? by.set(k, { code: s.code ?? '', name: s.name ?? '', site: names.get(id(r.siteId)) ?? '', expected: 0, scanned: 0 }).get(k)!
          x.expected++
          if (done.has(k)) x.scanned++
        }
      }
      const rows = [...by.values()].sort((a, b) => a.code.localeCompare(b.code)).map((x) => ({ ...x, missed: x.expected - x.scanned, rate: `${pct(x.scanned, x.expected)}%` }))
      return {
        title: 'Checkpoint-wise', summary: [['Checkpoints', rows.length], ['Expected scans', rows.reduce((a, r) => a + r.expected, 0)], ['Scanned', rows.reduce((a, r) => a + r.scanned, 0)], ['Missed', rows.reduce((a, r) => a + r.missed, 0)]],
        columns: [{ key: 'code', label: 'Code' }, { key: 'name', label: 'Checkpoint' }, { key: 'site', label: 'Site' }, { key: 'expected', label: 'Expected', align: 'right' }, { key: 'scanned', label: 'Scanned', align: 'right' }, { key: 'missed', label: 'Missed', align: 'right' }, { key: 'rate', label: 'Rate', align: 'right' }],
        rows,
      }
    },
  },
  {
    key: 'missed_checkpoints', title: 'Missed checkpoints', period: 'range', client: true,
    async run(c) {
      const names = await siteNames(c)
      const rounds = (await endedRounds(c)).filter((r) => r.status === 'partial' || r.status === 'missed')
      const rows: Array<Record<string, Cell>> = []
      for (const r of rounds) {
        const done = new Set((r.verified ?? []).map(id))
        for (const s of r.stops ?? []) if (!done.has(id(s.checkpointId))) rows.push({ date: r.shiftDate, time: hhmmLocal(r.dueAt, c.tz), route: r.routeName ?? '', site: names.get(id(r.siteId)) ?? '', code: s.code ?? '', name: s.name ?? '', mandatory: s.mandatory === false ? 'optional' : 'mandatory' })
      }
      return {
        title: 'Missed checkpoints', summary: [['Missed checkpoints', rows.length], ['Rounds affected', rounds.length]],
        columns: [{ key: 'date', label: 'Date' }, { key: 'time', label: 'Round' }, { key: 'route', label: 'Route' }, { key: 'site', label: 'Site' }, { key: 'code', label: 'Code' }, { key: 'name', label: 'Checkpoint' }, { key: 'mandatory', label: 'Type' }],
        rows,
      }
    },
  },
  {
    key: 'missed_patrols', title: 'Missed patrols', period: 'range', client: true,
    async run(c) {
      const names = await siteNames(c)
      const rounds = (await endedRounds(c)).filter((r) => r.status === 'partial' || r.status === 'missed')
      const rows = rounds.map((r) => ({ date: r.shiftDate, time: hhmmLocal(r.dueAt, c.tz), route: r.routeName ?? '', site: names.get(id(r.siteId)) ?? '', status: r.status, done: `${(r.verified ?? []).length} / ${(r.stops ?? []).length}` }))
      return {
        title: 'Missed patrols', summary: [['Missed', rows.filter((r) => r.status === 'missed').length], ['Partial', rows.filter((r) => r.status === 'partial').length]],
        columns: [{ key: 'date', label: 'Date' }, { key: 'time', label: 'Due' }, { key: 'route', label: 'Route' }, { key: 'site', label: 'Site' }, { key: 'status', label: 'Status' }, { key: 'done', label: 'Checkpoints', align: 'right' }],
        rows,
      }
    },
  },
  {
    key: 'incidents', title: 'Incidents', period: 'range', client: true,
    async run(c) {
      const names = await siteNames(c)
      const list = await Incident.find({ ...sitesQ(c), at: span(c) }).sort({ at: -1 }).lean()
      const rows = list.map((i) => ({ no: `IN-${i.number}`, when: dt(i.at, c.tz), site: names.get(id(i.siteId)) ?? '', category: i.category, severity: i.severity, guard: i.guardName ?? '', status: i.status, action: i.action ?? '' }))
      return {
        title: 'Incidents', summary: [['Incidents', rows.length], ['High / critical', list.filter((i) => i.severity === 'high' || i.severity === 'critical').length], ['Still open', list.filter((i) => i.status !== 'resolved' && i.status !== 'closed').length]],
        columns: [{ key: 'no', label: 'No.' }, { key: 'when', label: 'When' }, { key: 'site', label: 'Site' }, { key: 'category', label: 'Category' }, { key: 'severity', label: 'Severity' }, { key: 'guard', label: 'Guard' }, { key: 'status', label: 'Status' }, { key: 'action', label: 'Action taken' }],
        rows,
      }
    },
  },
  {
    key: 'sos', title: 'SOS history', period: 'range', client: true,
    async run(c) {
      const names = await siteNames(c)
      const list = await Sos.find({ ...sitesQ(c), at: span(c) }).sort({ at: -1 }).lean()
      const ackSec = (s: (typeof list)[number]) => (s.ackAt ? Math.round((s.ackAt.getTime() - s.at.getTime()) / 1000) : null)
      const rows = list.map((s) => ({ when: dt(s.at, c.tz), guard: s.guardName ?? '', site: names.get(id(s.siteId)) ?? '', status: s.status, level: ['supervisor', 'agency admin', 'client'][s.level ?? 0] ?? '', ackBy: s.ackByName ?? '', ackSec: ackSec(s), note: s.resolvedNote ?? '' }))
      const acked = list.map(ackSec).filter((x): x is number => x !== null)
      return {
        title: 'SOS history', summary: [['SOS', rows.length], ['Acknowledged', acked.length], ['Average answer', acked.length ? `${Math.round(acked.reduce((a, b) => a + b, 0) / acked.length)} s` : '—']],
        columns: [{ key: 'when', label: 'When' }, { key: 'guard', label: 'Guard' }, { key: 'site', label: 'Site' }, { key: 'status', label: 'Status' }, { key: 'level', label: 'Reached' }, { key: 'ackBy', label: 'Answered by' }, { key: 'ackSec', label: 'After (s)', align: 'right' }, { key: 'note', label: 'Resolution' }],
        rows,
      }
    },
  },
  {
    key: 'suspicious', title: 'Suspicious activity', period: 'range', client: false,
    async run(c) {
      const names = await siteNames(c)
      const list = await Flag.find({ ...sitesQ(c), at: span(c) }).sort({ at: -1 }).lean()
      const rows = list.map((f) => ({ when: dt(f.at, c.tz), guard: f.guardName ?? '', site: f.siteId ? names.get(id(f.siteId)) ?? '' : '', codes: (f.codes ?? []).join(', '), why: (f.codes ?? []).map((x) => REASON[x] ?? x).join('; '), status: f.status === 'open' ? 'to review' : f.status === 'accepted' ? 'accepted' : 'not valid', by: f.decidedByName ?? '', note: f.note ?? '' }))
      return {
        title: 'Suspicious activity', summary: [['Flags', rows.length], ['To review', list.filter((f) => f.status === 'open').length], ['Accepted', list.filter((f) => f.status === 'accepted').length], ['Not valid', list.filter((f) => f.status === 'rejected').length]],
        columns: [{ key: 'when', label: 'When' }, { key: 'guard', label: 'Guard' }, { key: 'site', label: 'Site' }, { key: 'codes', label: 'Codes' }, { key: 'why', label: 'Reasons' }, { key: 'status', label: 'Decision' }, { key: 'by', label: 'By' }, { key: 'note', label: 'Note' }],
        rows,
        note: 'Signals, not verdicts: each was decided by a supervisor with a note.',
      }
    },
  },
  {
    key: 'gps', title: 'GPS verification', period: 'range', client: true,
    async run(c) {
      const names = await siteNames(c)
      const scans = await Scan.find({ ...sitesQ(c), at: span(c) }, { siteId: 1, result: 1, reason: 1, acc: 1, distanceM: 1, flags: 1 }).lean()
      const by = new Map<string, { total: number; inside: number; weak: number; far: number; mock: number; indoor: number; accSum: number; accN: number }>()
      for (const s of scans) {
        const k = id(s.siteId)
        const x = by.get(k) ?? by.set(k, { total: 0, inside: 0, weak: 0, far: 0, mock: 0, indoor: 0, accSum: 0, accN: 0 }).get(k)!
        x.total++
        const fl = s.flags ?? []
        if (s.result === 'verified' && !fl.includes('INDOOR_GPS_SKIPPED')) x.inside++
        if (fl.includes('INDOOR_GPS_SKIPPED')) x.indoor++
        if (fl.includes('GPS_WEAK')) x.weak++
        if (fl.includes('GPS_OUT_OF_RANGE')) x.far++
        if (fl.includes('MOCK_LOCATION')) x.mock++
        if (s.acc != null) { x.accSum += s.acc; x.accN++ }
      }
      const rows = [...by.entries()].map(([k, x]) => ({ site: names.get(k) ?? '', total: x.total, inside: x.inside, rate: `${pct(x.inside, x.total)}%`, indoor: x.indoor, weak: x.weak, far: x.far, mock: x.mock, acc: x.accN ? `±${Math.round(x.accSum / x.accN)} m` : '' }))
      return {
        title: 'GPS verification', summary: [['Scans', scans.length], ['Inside radius', rows.reduce((a, r) => a + r.inside, 0)], ['Fake location', rows.reduce((a, r) => a + r.mock, 0)]],
        columns: [{ key: 'site', label: 'Site' }, { key: 'total', label: 'Scans', align: 'right' }, { key: 'inside', label: 'Inside radius', align: 'right' }, { key: 'rate', label: 'Rate', align: 'right' }, { key: 'indoor', label: 'Indoor', align: 'right' }, { key: 'weak', label: 'Weak GPS', align: 'right' }, { key: 'far', label: 'Too far', align: 'right' }, { key: 'mock', label: 'Fake location', align: 'right' }, { key: 'acc', label: 'Avg accuracy', align: 'right' }],
        rows,
      }
    },
  },
  {
    key: 'supervisors', title: 'Supervisor performance', period: 'range', client: false,
    async run(c) {
      const sups = await User.find({ role: { $in: ['supervisor', 'agency_admin'] }, ...(c.siteIds ? { siteIds: { $in: c.siteIds.map(oid) } } : {}) }, { name: 1, role: 1 }).sort({ name: 1 }).lean()
      const t = span(c)
      const [sos, flags, alerts, incidents] = await Promise.all([
        Sos.find({ ...sitesQ(c), ackAt: t }, { ackBy: 1, ackAt: 1, at: 1 }).lean(),
        Flag.find({ ...sitesQ(c), decidedAt: t }, { decidedBy: 1 }).lean(),
        Alert.find({ ...sitesQ(c), ackAt: t }, { ackBy: 1 }).lean(),
        Incident.find({ ...sitesQ(c), 'history.at': t }, { history: 1 }).lean(),
      ])
      const rows = sups.map((u) => {
        const k = id(u._id)
        const mine = sos.filter((s) => s.ackBy && id(s.ackBy) === k)
        const handled = incidents.filter((i) => (i.history ?? []).some((h) => h.byId && id(h.byId) === k && h.kind !== 'reported')).length
        return {
          name: u.name, role: u.role === 'agency_admin' ? 'admin' : 'supervisor', sos: mine.length,
          sosSec: mine.length ? Math.round(mine.reduce((a, s) => a + (s.ackAt!.getTime() - s.at.getTime()) / 1000, 0) / mine.length) : null,
          incidents: handled, reviews: flags.filter((f) => f.decidedBy && id(f.decidedBy) === k).length, alerts: alerts.filter((a) => a.ackBy && id(a.ackBy) === k).length,
        }
      })
      return {
        title: 'Supervisor performance', summary: [['People', rows.length], ['SOS answered', rows.reduce((a, r) => a + r.sos, 0)], ['Reviews decided', rows.reduce((a, r) => a + r.reviews, 0)]],
        columns: [{ key: 'name', label: 'Name' }, { key: 'role', label: 'Role' }, { key: 'sos', label: 'SOS answered', align: 'right' }, { key: 'sosSec', label: 'Avg answer (s)', align: 'right' }, { key: 'incidents', label: 'Incidents handled', align: 'right' }, { key: 'reviews', label: 'Reviews decided', align: 'right' }, { key: 'alerts', label: 'Alerts acknowledged', align: 'right' }],
        rows,
      }
    },
  },
  {
    key: 'client_compliance', title: 'Client compliance', period: 'range', client: true,
    async run(c) {
      const names = await siteNames(c)
      const rounds = await endedRounds(c)
      const t = span(c)
      const [incidents, sos] = await Promise.all([Incident.find({ ...sitesQ(c), at: t }, { siteId: 1 }).lean(), Sos.find({ ...sitesQ(c), at: t }, { siteId: 1 }).lean()])
      const rows = [...names.entries()].map(([k, name]) => {
        const rs = rounds.filter((r) => id(r.siteId) === k)
        const done = rs.filter((r) => isDone(r.status)).length
        return { site: name, rounds: rs.length, completed: rs.filter((r) => r.status === 'completed').length, late: rs.filter((r) => r.status === 'late').length, partial: rs.filter((r) => r.status === 'partial').length, missed: rs.filter((r) => r.status === 'missed').length, compliance: `${pct(done, rs.length)}%`, incidents: incidents.filter((i) => id(i.siteId) === k).length, sos: sos.filter((s) => id(s.siteId) === k).length }
      }).sort((a, b) => a.site.localeCompare(b.site))
      const done = rounds.filter((r) => isDone(r.status)).length
      return {
        title: 'Client compliance', summary: [['Sites', rows.length], ['Rounds', rounds.length], ['Compliance', `${pct(done, rounds.length)}%`]],
        columns: [{ key: 'site', label: 'Site' }, { key: 'rounds', label: 'Rounds', align: 'right' }, { key: 'completed', label: 'On time', align: 'right' }, { key: 'late', label: 'Late', align: 'right' }, { key: 'partial', label: 'Partial', align: 'right' }, { key: 'missed', label: 'Missed', align: 'right' }, { key: 'compliance', label: 'Compliance', align: 'right' }, { key: 'incidents', label: 'Incidents', align: 'right' }, { key: 'sos', label: 'SOS', align: 'right' }],
        rows,
        note: 'Compliance = rounds completed (on time or late) ÷ rounds that have ended.',
      }
    },
  },
  {
    key: 'handover', title: 'Duty handover', period: 'range', client: false,
    async run(c) {
      const names = await siteNames(c)
      const list = await Handover.find({ ...sitesQ(c), at: span(c) }).sort({ at: -1 }).lean()
      const rows = list.map((h) => ({ when: dt(h.at, c.tz), site: names.get(id(h.siteId)) ?? '', from: h.fromName ?? '', to: h.toName ?? '', rounds: h.stats ? `${h.stats.roundsDone ?? 0} / ${h.stats.roundsTotal ?? 0}` : '', incidents: h.stats?.incidents ?? 0, notes: h.notes ?? '', checklist: (h.checklist ?? []).join(', '), seen: h.seenAt ? dt(h.seenAt, c.tz) : 'not yet' }))
      return {
        title: 'Duty handover', summary: [['Handovers', rows.length], ['Read by next guard', list.filter((h) => h.seenAt).length]],
        columns: [{ key: 'when', label: 'When' }, { key: 'site', label: 'Site' }, { key: 'from', label: 'From' }, { key: 'to', label: 'To' }, { key: 'rounds', label: 'Rounds' }, { key: 'incidents', label: 'Incidents', align: 'right' }, { key: 'notes', label: 'Notes' }, { key: 'checklist', label: 'Checklist' }, { key: 'seen', label: 'Read' }],
        rows,
      }
    },
  },
]

export const reportByKey = (k: string) => REPORTS.find((r) => r.key === k) ?? null
