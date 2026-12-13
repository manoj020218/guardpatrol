/**
 * Attendance day rules (monthly grid, payroll export). Ported from EdgeFolio cloud
 * `VPS/cloud/src/lib/dayStatus.js` + `time.js`, extended with the kit A6 rules:
 * late after / early leave before / overtime after / half day below.
 *
 * A duty belongs to its shiftDate = local date it STARTED, so a 22:00 → 06:00 night
 * duty is one day (spec B7). Pure functions: used by the server and the web.
 */

const DAY_MS = 86_400_000
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/
/** A flat unpaid break is deducted only from days of 5 h or more (EdgeFolio rule). */
export const FLAT_BREAK_AFTER_MIN = 300

export type ShiftRule = {
  id?: string | null
  name: string
  start: string // HH:MM local
  end: string // HH:MM local; earlier than start = overnight
  breakMin: number // unpaid break, minutes
  weeklyOff: number[] // 0 = Sunday … 6 = Saturday
  isDefault?: boolean
}

export type AttendanceRules = {
  lateAfterMin: number // grace after shift start
  earlyBeforeMin: number // grace before shift end
  otAfterMin: number // net minutes after which overtime starts
  halfDayBelowMin: number // net minutes below which a day is a half day (0 = off)
}

export const DEFAULT_RULES: AttendanceRules = { lateAfterMin: 10, earlyBeforeMin: 15, otAfterMin: 510, halfDayBelowMin: 240 }
export const DEFAULT_SHIFT: ShiftRule = { name: 'Day 08–20', start: '08:00', end: '20:00', breakMin: 0, weeklyOff: [], isDefault: true }

export const isHHMM = (v: unknown): v is string => typeof v === 'string' && HHMM.test(v)
export const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}
export const isOvernight = (s: Pick<ShiftRule, 'start' | 'end'>) => toMin(s.end) < toMin(s.start)
/** Shift length in minutes (overnight aware). */
export const shiftLengthMin = (s: Pick<ShiftRule, 'start' | 'end'>) => (toMin(s.end) - toMin(s.start) + 1440) % 1440 || 1440
/** minutes → hours, 2 decimals, half-up with integer arithmetic (EdgeFolio hours2dp). */
export const hours2dp = (minutes: number) => Math.floor((200 * minutes + 60) / 120) / 100
export const hhmmOf = (minutes: number) => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`

/** UTC offset (minutes) of an IANA zone at an instant, e.g. Asia/Kolkata → 330. */
export function tzOffsetMin(timeZone: string, at: Date): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(at)
      .map((x) => [x.type, x.value]),
  )
  const asUtc = Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour! % 24, +p.minute!, +p.second!)
  return Math.round((asUtc - (at.getTime() - at.getMilliseconds())) / 60_000)
}

/** UTC instant for a local date (YYYY-MM-DD) + HH:MM in a zone. */
export function instantOf(date: string, hhmm: string, timeZone: string): Date {
  const guess = new Date(`${date}T${hhmm}:00Z`)
  const first = new Date(guess.getTime() - tzOffsetMin(timeZone, guess) * 60_000)
  const off = tzOffsetMin(timeZone, first) // second look: correct across a DST change
  return new Date(guess.getTime() - off * 60_000)
}

/** Local "YYYY-MM-DD" and "HH:MM" of an instant. */
export function localParts(at: Date, timeZone: string): { date: string; time: string } {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(at)
      .map((x) => [x.type, x.value]),
  )
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${String(+p.hour! % 24).padStart(2, '0')}:${p.minute}` }
}

export const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10)
export const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay()
export const daysOfMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number)
  const n = new Date(Date.UTC(y!, m!, 0)).getUTCDate()
  return Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)
}

export type DayStatus = 'present' | 'late' | 'half_day' | 'absent' | 'weekly_off' | 'holiday' | 'leave' | 'incomplete' | 'on_duty'
/** Grid marks (kit A6) + their meaning. */
export const DAY_MARK: Record<DayStatus, { mark: string; label: string; tone: 'ok' | 'warn' | 'bad' | 'idle' | 'info' }> = {
  present: { mark: 'P', label: 'Present', tone: 'ok' },
  late: { mark: 'L', label: 'Late', tone: 'warn' },
  half_day: { mark: '½', label: 'Half day', tone: 'warn' },
  absent: { mark: 'A', label: 'Absent', tone: 'bad' },
  weekly_off: { mark: 'WO', label: 'Weekly off', tone: 'idle' },
  holiday: { mark: 'H', label: 'Holiday', tone: 'idle' },
  leave: { mark: 'LV', label: 'Leave', tone: 'info' },
  incomplete: { mark: 'I', label: 'No check-out', tone: 'bad' },
  on_duty: { mark: 'OD', label: 'On duty now', tone: 'info' },
}

export type DutyTimes = { inAt: Date | string; outAt?: Date | string | null }

export type DayResult = {
  date: string
  status: DayStatus
  inAt: string | null // first check-in (ISO)
  outAt: string | null // last check-out (ISO)
  grossMin: number
  breakMin: number
  netMin: number
  lateMin: number
  earlyMin: number
  otMin: number
  offDayWorked: boolean
  holidayName: string | null
}

/**
 * One guard-day. `duties` = that guard's duties whose shiftDate is `date`.
 * Returns null for days after `today` (pass today = null to keep them).
 */
export function computeDay(a: {
  date: string
  duties: DutyTimes[]
  shift: ShiftRule
  rules?: AttendanceRules
  timeZone?: string
  holidayName?: string | null
  leave?: boolean
  today?: string | null
}): DayResult | null {
  const rules = a.rules ?? DEFAULT_RULES
  const tz = a.timeZone ?? 'Asia/Kolkata'
  const holidayName = a.holidayName ?? null
  if (a.today && a.date > a.today) return null
  const weeklyOff = a.shift.weeklyOff.includes(weekdayOf(a.date))
  const offDay = Boolean(holidayName) || weeklyOff
  const day: DayResult = { date: a.date, status: 'absent', inAt: null, outAt: null, grossMin: 0, breakMin: 0, netMin: 0, lateMin: 0, earlyMin: 0, otMin: 0, offDayWorked: false, holidayName }

  const duties = a.duties.map((d) => ({ inAt: new Date(d.inAt), outAt: d.outAt ? new Date(d.outAt) : null })).sort((x, y) => x.inAt.getTime() - y.inAt.getTime())
  if (duties.length) {
    const first = duties[0]!.inAt
    const done = duties.filter((d) => d.outAt)
    const open = duties.some((d) => !d.outAt)
    const lastOut = done.length ? new Date(Math.max(...done.map((d) => d.outAt!.getTime()))) : null
    day.inAt = first.toISOString()
    day.outAt = lastOut ? lastOut.toISOString() : null
    day.grossMin = done.reduce((s, d) => s + Math.max(0, Math.round((d.outAt!.getTime() - d.inAt.getTime()) / 60_000)), 0)
    day.breakMin = a.shift.breakMin > 0 && day.grossMin >= FLAT_BREAK_AFTER_MIN ? Math.min(day.grossMin, a.shift.breakMin) : 0
    day.netMin = day.grossMin - day.breakMin
    day.offDayWorked = offDay

    if (!offDay) {
      const start = instantOf(a.date, a.shift.start, tz)
      if (first.getTime() > start.getTime() + rules.lateAfterMin * 60_000) day.lateMin = Math.round((first.getTime() - start.getTime()) / 60_000)
      if (!open && lastOut) {
        let end = instantOf(a.date, a.shift.end, tz)
        if (isOvernight(a.shift)) end = new Date(end.getTime() + DAY_MS)
        if (lastOut.getTime() < end.getTime() - rules.earlyBeforeMin * 60_000) day.earlyMin = Math.round((end.getTime() - lastOut.getTime()) / 60_000)
      }
    }
    if (open) {
      // Still open: "on duty" while the shift could still be running, otherwise a missed check-out.
      const age = Date.now() - duties[duties.length - 1]!.inAt.getTime()
      day.status = age < (shiftLengthMin(a.shift) + 240) * 60_000 ? 'on_duty' : 'incomplete'
    } else {
      day.otMin = Math.max(0, day.netMin - rules.otAfterMin)
      day.status = rules.halfDayBelowMin > 0 && day.netMin < rules.halfDayBelowMin ? 'half_day' : day.lateMin > 0 ? 'late' : 'present'
    }
    return day
  }
  if (a.leave && !offDay) day.status = 'leave'
  else if (holidayName) day.status = 'holiday'
  else if (weeklyOff) day.status = 'weekly_off'
  else if (a.leave) day.status = 'leave'
  return day
}

export type MonthSummary = {
  present: number // P + L
  late: number
  halfDays: number
  absent: number
  leave: number
  weeklyOffs: number
  holidays: number
  incomplete: number
  dutyDays: number // P + L + ½ × 0.5
  netMin: number
  lateMin: number
  earlyDays: number
  earlyMin: number
  otMin: number
}

export function summarize(days: DayResult[]): MonthSummary {
  const s: MonthSummary = { present: 0, late: 0, halfDays: 0, absent: 0, leave: 0, weeklyOffs: 0, holidays: 0, incomplete: 0, dutyDays: 0, netMin: 0, lateMin: 0, earlyDays: 0, earlyMin: 0, otMin: 0 }
  for (const d of days) {
    if (d.status === 'present' || d.status === 'late') s.present++
    if (d.status === 'late') s.late++
    if (d.status === 'half_day') s.halfDays++
    if (d.status === 'absent') s.absent++
    if (d.status === 'leave') s.leave++
    if (d.status === 'weekly_off') s.weeklyOffs++
    if (d.status === 'holiday') s.holidays++
    if (d.status === 'incomplete') s.incomplete++
    s.netMin += d.netMin
    s.lateMin += d.lateMin
    if (d.earlyMin > 0) { s.earlyDays++; s.earlyMin += d.earlyMin }
    s.otMin += d.otMin
  }
  s.dutyDays = s.present + s.halfDays * 0.5
  return s
}

/** Validates a shift body (server + web forms). Returns an error message or null. */
export function shiftError(s: Partial<ShiftRule>): string | null {
  if (!s.name || !s.name.trim()) return 'Shift name is required'
  if (!isHHMM(s.start) || !isHHMM(s.end)) return 'Start and end must be HH:MM'
  if (s.start === s.end) return 'Start and end cannot be the same'
  if (s.breakMin !== undefined && (!Number.isInteger(s.breakMin) || s.breakMin < 0 || s.breakMin > 240)) return 'Break must be 0–240 minutes'
  if (s.weeklyOff && !s.weeklyOff.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) return 'Weekly off must be weekdays 0–6'
  return null
}
