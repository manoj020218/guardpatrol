import { describe, expect, it } from 'vitest'
import request from 'supertest'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import ExcelJS from 'exceljs'
import { daysOfMonth, weekdayOf } from '@jgp/shared'
import { app, newAgency, nextPhone, useDb } from './helpers'

useDb()

const SITE = { name: 'Kota Textiles Unit 2', lat: 26.9, lng: 75.8, radiusM: 150, minAccuracyM: 30 }
/** Last month, so every day is in the past whatever the date the tests run. */
const now = new Date()
const MONTH = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)).toISOString().slice(0, 7)
const DAYS = daysOfMonth(MONTH)
const D = (n: number) => DAYS[n - 1]!
const sundayOf = DAYS.find((d) => weekdayOf(d) === 0)!
const binary = (res: request.Response, cb: (e: Error | null, b: Buffer) => void) => {
  const chunks: Buffer[] = []
  res.on('data', (c: Buffer) => chunks.push(c))
  res.on('end', () => cb(null, Buffer.concat(chunks)))
}

async function setup() {
  const a = await newAgency()
  const site = (await request(app).post('/api/sites').set(a.auth).send(SITE)).body.site
  const phone = nextPhone()
  const g = (await request(app).post('/api/users').set(a.auth).send({ role: 'guard', name: 'Ramesh Kumar', phone, pin: '4821', empId: 'SF-1042', siteIds: [site.id] })).body.user
  const sup = async (siteIds: string[]) => {
    const email = `sup-${randomUUID().slice(0, 6)}@x.test`
    await request(app).post('/api/users').set(a.auth).send({ role: 'supervisor', name: 'Naresh Choudhary', email, password: 'Temp-pass-123', siteIds })
    const l = await request(app).post('/api/auth/login').send({ login: email, password: 'Temp-pass-123' })
    return { Authorization: `Bearer ${l.body.accessToken}` }
  }
  return { a, site, g, phone, sup }
}
const correct = (auth: Record<string, string>, body: Record<string, unknown>) => request(app).post('/api/corrections').set(auth).send(body)
const grid = async (auth: Record<string, string>) => (await request(app).get(`/api/attendance/month?month=${MONTH}`).set(auth)).body

describe('shifts + holidays', () => {
  it('default shift appears on first use; night shift assignable; deleting falls back to default', async () => {
    const { a, g } = await setup()
    const list = (await request(app).get('/api/shifts').set(a.auth)).body.shifts
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ isDefault: true, guards: 1 })
    expect((await request(app).post('/api/shifts').set(a.auth).send({ name: 'Bad', start: '08:00', end: '08:00' })).body.code).toBe('INVALID_SHIFT')
    const night = (await request(app).post('/api/shifts').set(a.auth).send({ name: 'Night', start: '22:00', end: '06:00', breakMin: 30 })).body.shift
    expect((await request(app).patch(`/api/users/${g.id}`).set(a.auth).send({ shiftId: night.id })).body.user.shiftId).toBe(night.id)
    expect((await request(app).delete(`/api/shifts/${list[0].id}`).set(a.auth)).body.code).toBe('DEFAULT_REQUIRED')
    expect((await request(app).delete(`/api/shifts/${night.id}`).set(a.auth)).status).toBe(200)
    expect((await request(app).get('/api/users?role=guard').set(a.auth)).body.users[0].shiftId).toBeNull()
  })
  it('holiday shows as H in the grid', async () => {
    const { a, g } = await setup()
    await request(app).post('/api/holidays').set(a.auth).send({ date: D(15), name: 'Festival' })
    const row = (await grid(a.auth)).rows.find((r: any) => r.guard.id === g.id)
    expect(row.days[14].status).toBe('holiday')
  })
})

describe('monthly grid + corrections (kit A6)', () => {
  it('B7: admin correction for a night duty → one present day dated the start, worked hours net of break', async () => {
    const { a, g } = await setup()
    const night = (await request(app).post('/api/shifts').set(a.auth).send({ name: 'Night', start: '22:00', end: '06:00', breakMin: 30 })).body.shift
    await request(app).patch(`/api/users/${g.id}`).set(a.auth).send({ shiftId: night.id })
    const r = await correct(a.auth, { guardId: g.id, date: D(10), kind: 'times', inTime: '21:58', outTime: '06:05', reason: 'Phone was dead' })
    expect(r.status).toBe(201)
    expect(r.body.correction.status).toBe('approved') // admin's own entry applies at once
    const body = await grid(a.auth)
    expect(body.dates).toHaveLength(DAYS.length)
    const row = body.rows.find((x: any) => x.guard.id === g.id)
    expect(row.shift.name).toBe('Night')
    expect(row.days[9]).toMatchObject({ status: 'present', grossMin: 487, netMin: 457, lateMin: 0, earlyMin: 0 })
    expect(row.days[10].status).toBe('absent') // the next calendar day is NOT touched
    const day = (await request(app).get(`/api/attendance/guard-day?guardId=${g.id}&date=${D(10)}`).set(a.auth)).body
    expect(day.duties[0].in).toMatchObject({ method: 'manual', flags: ['corrected'] })
  })

  it('late / early / OT / half day from the agency rules; rules can be changed', async () => {
    const { a, g } = await setup()
    await correct(a.auth, { guardId: g.id, date: D(3), kind: 'times', inTime: '08:30', outTime: '20:00', reason: 'x late' })
    await correct(a.auth, { guardId: g.id, date: D(4), kind: 'times', inTime: '08:00', outTime: '11:00', reason: 'x short' })
    let row = (await grid(a.auth)).rows[0]
    expect(row.days[2]).toMatchObject({ status: 'late', lateMin: 30, otMin: 690 - 510 })
    expect(row.days[3].status).toBe('half_day')
    expect(row.summary).toMatchObject({ present: 1, late: 1, halfDays: 1, dutyDays: 1.5 })
    await request(app).patch('/api/tenant').set(a.auth).send({ settings: { attendance: { lateAfterMin: 45, halfDayBelowMin: 0 } } })
    row = (await grid(a.auth)).rows[0]
    expect(row.days[2].status).toBe('present')
    expect(row.days[3].status).toBe('present')
  })

  it('supervisor request waits; same supervisor cannot approve it; admin approves; other-site supervisor refused', async () => {
    const { a, g, site, sup } = await setup()
    const s1 = await sup([site.id])
    const outsider = await sup([])
    expect((await correct(outsider, { guardId: g.id, date: D(5), kind: 'leave', reason: 'Sick' })).status).toBe(403)
    const c = (await correct(s1, { guardId: g.id, date: D(5), kind: 'leave', reason: 'Sick, told on phone' })).body.correction
    expect(c.status).toBe('pending')
    expect((await correct(s1, { guardId: g.id, date: D(5), kind: 'leave', reason: 'again' })).body.code).toBe('ALREADY_PENDING')
    expect((await request(app).post(`/api/corrections/${c.id}/decide`).set(s1).send({ decision: 'approve' })).status).toBe(403)
    expect((await request(app).get('/api/corrections').set(a.auth)).body.corrections).toHaveLength(1)
    expect((await request(app).post(`/api/corrections/${c.id}/decide`).set(a.auth).send({ decision: 'approve' })).body.correction.status).toBe('approved')
    expect((await grid(a.auth)).rows[0].days[4].status).toBe('leave')
    expect((await request(app).post(`/api/corrections/${c.id}/decide`).set(a.auth).send({ decision: 'reject' })).body.code).toBe('ALREADY_DECIDED')
  })

  it('guard asks from the app; supervisor of the site rejects; guard sees the answer', async () => {
    const { a, g, site, phone, sup } = await setup()
    const l = await request(app).post('/api/auth/login').send({ login: phone, pin: '4821', deviceUid: 'test-phone-0001' })
    const gh = { Authorization: `Bearer ${l.body.accessToken}`, 'X-Device-Uid': 'test-phone-0001' }
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10)
    expect((await request(app).post('/api/mobile/corrections').set(gh).send({ date: '2020-01-01', kind: 'leave', reason: 'old day' })).body.code).toBe('DATE_RANGE')
    const c = (await request(app).post('/api/mobile/corrections').set(gh).send({ date: yesterday, kind: 'times', outTime: '20:00', reason: 'Forgot to end duty' })).body.correction
    expect(c).toMatchObject({ status: 'pending', requestedRole: 'guard' })
    const s1 = await sup([site.id])
    await request(app).post(`/api/corrections/${c.id}/decide`).set(s1).send({ decision: 'reject', note: 'No check-in that day' })
    expect((await request(app).get('/api/mobile/corrections').set(gh)).body.corrections[0]).toMatchObject({ status: 'rejected', decisionNote: 'No check-in that day' })
    void a; void g
  })

  it('weekly off from the shift; a correction with only a check-out and no duty is refused', async () => {
    const { a, g } = await setup()
    const list = (await request(app).get('/api/shifts').set(a.auth)).body.shifts
    await request(app).patch(`/api/shifts/${list[0].id}`).set(a.auth).send({ weeklyOff: [0] })
    expect((await grid(a.auth)).rows[0].days[DAYS.indexOf(sundayOf)].status).toBe('weekly_off')
    expect((await correct(a.auth, { guardId: g.id, date: D(6), kind: 'times', outTime: '20:00', reason: 'only out' })).body.code).toBe('IN_TIME_REQUIRED')
  })
})

describe('exports', () => {
  it('payroll workbook: Summary + Daily, headers in row 1, numbers typed', async () => {
    const { a, g } = await setup()
    await correct(a.auth, { guardId: g.id, date: D(2), kind: 'times', inTime: '08:00', outTime: '20:00', reason: 'Phone was off' })
    const r = await request(app).get(`/api/attendance/export.xlsx?month=${MONTH}`).set(a.auth).buffer(true).parse(binary)
    expect(r.status).toBe(200)
    expect(r.headers['content-disposition']).toContain(`guard-attendance-${MONTH}.xlsx`)
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(r.body)
    const sum = wb.getWorksheet('Summary')!
    expect(sum.getRow(1).getCell(1).value).toBe('Employee ID')
    expect(sum.getRow(2).getCell(1).value).toBe('SF-1042')
    expect(sum.getRow(2).getCell(6).value).toBe(1) // Present
    const daily = wb.getWorksheet('Daily')!
    expect(daily.rowCount).toBe(1 + DAYS.length)
    expect(daily.getRow(3).getCell(6).value).toBe('08:00')
  })

  it('B8: EdgeFolio ALOG file — parsed by EdgeFolio\'s own parser when it is on this machine', async () => {
    const { a, g } = await setup()
    await correct(a.auth, { guardId: g.id, date: D(8), kind: 'times', inTime: '22:00', outTime: '06:00', reason: 'night' })
    const r = await request(app).get(`/api/attendance/export-edgefolio.txt?month=${MONTH}`).set(a.auth)
    expect(r.status).toBe(200)
    const lines = r.text.trim().split(/\r\n/)
    expect(lines[0]).toBe('No\tTMNo\tEnNo\tName\tIn/Out\tDateTime')
    expect(lines[1]).toBe(`1\t1\tSF-1042\tRamesh Kumar\tIn\t${D(8).replace(/-/g, '/')} 22:00:00`)
    expect(lines[2]?.split('\t')[5]).toBe(`${DAYS[8]!.replace(/-/g, '/')} 06:00:00`)
    const edge = 'D:/IOT Device/Salary_On/smart_salary/EdgeFolio/EDGE/backend/services/alogService.js'
    if (existsSync(edge)) {
      const { parseAlogFile } = createRequire(import.meta.url)(edge)
      const parsed = parseAlogFile(Buffer.from(r.text, 'utf8'))
      expect(parsed.records.map((x: any) => [x.machineEmpId, x.direction, x.punchDate, x.punchTime])).toEqual([
        ['SF-1042', 'in', D(8), '22:00'], ['SF-1042', 'out', DAYS[8], '06:00'],
      ])
    }
  })
})

describe('guard import (Excel)', () => {
  async function file(rows: Array<Array<string>>) {
    const wb = new ExcelJS.Workbook()
    const ws = wb.addWorksheet('Guards')
    ws.addRow(['Name', 'Mobile', 'PIN', 'Employee ID', 'Site', 'Shift'])
    rows.forEach((r) => ws.addRow(r))
    return Buffer.from(await wb.xlsx.writeBuffer()).toString('base64')
  }
  it('preview finds every problem; commit creates the good rows and returns made-up PINs once; plan limit', async () => {
    const { a, phone } = await setup()
    const tpl = await request(app).get('/api/users/import-template.xlsx').set(a.auth).buffer(true).parse(binary)
    const twb = new ExcelJS.Workbook(); await twb.xlsx.load(tpl.body)
    expect(twb.getWorksheet('Help')!.getColumn(2).values).toContain(SITE.name)
    const p1 = nextPhone(); const p2 = nextPhone()
    const data = await file([
      ['Suresh Meena', p1, '', 'SF-2001', SITE.name, ''],
      ['Pooja Sharma', p2, '1234', '', '', 'Day 08–20'],
      ['Dup', p2, '', '', '', ''],
      ['Bad phone', '12345', '', '', '', ''],
      ['Taken', phone, '', '', '', ''],
      ['Nowhere', nextPhone(), '', '', 'Unknown site', ''],
      ['Bad pin', nextPhone(), '12', '', '', ''],
    ])
    const pre = (await request(app).post('/api/users/import').set(a.auth).send({ fileData: data })).body
    expect(pre).toMatchObject({ good: 2, bad: 5 })
    expect(pre.rows.map((r: any) => r.error)).toEqual([null, null, 'Same mobile twice in the file', 'Mobile must be a 10-digit Indian number', 'This mobile number is already registered', 'Site "Unknown site" not found', 'PIN must be 4–6 digits'])
    expect((await request(app).get('/api/users?role=guard').set(a.auth)).body.users).toHaveLength(1) // nothing created yet
    const done = (await request(app).post('/api/users/import').set(a.auth).send({ fileData: data, commit: true })).body
    expect(done.created).toHaveLength(2)
    expect(done.created[0].pin).toMatch(/^\d{4}$/)
    expect(done.created[1].pin).toBeNull() // PIN given in the file is not echoed
    const login = await request(app).post('/api/auth/login').send({ login: p1, pin: done.created[0].pin, deviceUid: 'test-phone-0009' })
    expect(login.status).toBe(200)
    const big = await file(Array.from({ length: 9 }, (_, i) => [`Guard ${i}`, nextPhone(), '', '', '', '']))
    expect((await request(app).post('/api/users/import').set(a.auth).send({ fileData: big, commit: true })).body.code).toBe('PLAN_LIMIT')
  })
})
