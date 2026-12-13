import ExcelJS from 'exceljs'
import { randomInt } from 'node:crypto'
import { runUnscoped } from '../db/tenantContext'
import { Shift } from '../models/Shift'
import { Site } from '../models/Site'
import { User } from '../models/User'
import { AppError } from '../utils/AppError'
import { isPhone, normalizePhone } from '../utils/phone'
import { loadShifts } from './month.service'

export const IMPORT_MAX_ROWS = 500
const HEADERS: Record<string, string[]> = {
  name: ['name', 'guard name', 'full name'],
  phone: ['mobile', 'mobile number', 'phone', 'phone number'],
  pin: ['pin', 'login pin'],
  empId: ['employee id', 'emp id', 'empid', 'employee code', 'emp code'],
  site: ['site', 'site name'],
  shift: ['shift', 'shift name'],
}

export type ImportRow = { row: number; name: string; phone: string; empId: string | null; site: string | null; shift: string | null; pinGiven: boolean; error: string | null }

const cellText = (v: ExcelJS.CellValue): string => {
  if (v === null || v === undefined) return ''
  if (typeof v === 'object') {
    if ('text' in v && typeof v.text === 'string') return v.text
    if ('result' in v && v.result !== undefined) return String(v.result)
    if ('richText' in v) return v.richText.map((t) => t.text).join('')
  }
  return String(v)
}

/** Template: sheet "Guards" (row 1 = headers) + "Help" with the agency's site and shift names. */
export async function importTemplate(): Promise<Buffer> {
  const [sites, shifts] = await Promise.all([Site.find({ status: 'active' }, { name: 1 }).sort({ name: 1 }).lean(), loadShifts()])
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Guards')
  ws.columns = [
    { header: 'Name', key: 'name', width: 26 }, { header: 'Mobile', key: 'phone', width: 14, style: { numFmt: '@' } },
    { header: 'PIN', key: 'pin', width: 8, style: { numFmt: '@' } }, { header: 'Employee ID', key: 'empId', width: 14, style: { numFmt: '@' } },
    { header: 'Site', key: 'site', width: 28 }, { header: 'Shift', key: 'shift', width: 16 },
  ]
  ws.getRow(1).font = { bold: true }
  ws.views = [{ state: 'frozen', ySplit: 1 }]
  const help = wb.addWorksheet('Help')
  help.columns = [{ width: 34 }, { width: 60 }]
  const lines: string[][] = [
    ['Fill the "Guards" sheet, one guard per row. Row 1 must stay as it is.', ''],
    ['Name', 'Required'],
    ['Mobile', 'Required. 10-digit Indian mobile — the guard logs in with it'],
    ['PIN', '4–6 digits. Leave empty and a PIN is made for you (shown once after import)'],
    ['Employee ID', 'Optional. Also used as EnNo in the EdgeFolio file'],
    ['Site', 'Optional. Exactly one of the site names below'],
    ['Shift', 'Optional. One of the shift names below; empty = default shift'],
    ['', ''],
    ['Your sites', ''], ...sites.map((s) => ['', s.name]),
    ['', ''],
    ['Your shifts', ''], ...shifts.map((s) => ['', `${s.name}${s.isDefault ? ' (default)' : ''}`]),
  ]
  lines.forEach((l) => help.addRow(l))
  help.getRow(1).font = { bold: true }
  return Buffer.from(await wb.xlsx.writeBuffer())
}

/** Reads and checks every row. Nothing is created here. */
export async function checkImport(fileBase64: string): Promise<{ rows: ImportRow[]; pins: Map<number, string> }> {
  const wb = new ExcelJS.Workbook()
  try { await wb.xlsx.load(Buffer.from(fileBase64, 'base64') as unknown as ArrayBuffer) } catch { throw AppError.badRequest('This is not an Excel (.xlsx) file', 'BAD_FILE') }
  const ws = wb.getWorksheet('Guards') ?? wb.worksheets[0]
  if (!ws) throw AppError.badRequest('The file has no sheet', 'BAD_FILE')
  const head = (ws.getRow(1).values as ExcelJS.CellValue[]).map((v) => cellText(v).trim().toLowerCase())
  const col: Record<string, number> = {}
  for (const [k, aliases] of Object.entries(HEADERS)) { const i = head.findIndex((h) => aliases.includes(h)); if (i > 0) col[k] = i }
  if (!col.name || !col.phone) throw AppError.badRequest('Row 1 needs at least the columns Name and Mobile', 'BAD_HEADER')

  const [sites, shifts] = await Promise.all([Site.find({ status: 'active' }, { name: 1 }).lean(), Shift.find({}, { name: 1 }).lean()])
  const siteBy = new Map(sites.map((s) => [s.name.trim().toLowerCase(), s]))
  const shiftBy = new Map(shifts.map((s) => [s.name.trim().toLowerCase(), s]))
  const rows: ImportRow[] = []
  const pins = new Map<number, string>()
  const seen = new Set<string>()
  ws.eachRow({ includeEmpty: false }, (r, n) => {
    if (n === 1) return
    const get = (k: string) => (col[k] ? cellText(r.getCell(col[k]!).value).trim() : '')
    const name = get('name'); const rawPhone = get('phone')
    if (!name && !rawPhone) return
    const phone = normalizePhone(rawPhone)
    const pin = get('pin'); const empId = get('empId'); const site = get('site'); const shift = get('shift')
    let error: string | null = null
    if (name.length < 2 || name.length > 100) error = 'Name is missing'
    else if (!isPhone(rawPhone)) error = 'Mobile must be a 10-digit Indian number'
    else if (seen.has(phone)) error = 'Same mobile twice in the file'
    else if (pin && !/^\d{4,6}$/.test(pin)) error = 'PIN must be 4–6 digits'
    else if (empId.length > 30) error = 'Employee ID is too long'
    else if (site && !siteBy.has(site.toLowerCase())) error = `Site "${site}" not found`
    else if (shift && !shiftBy.has(shift.toLowerCase())) error = `Shift "${shift}" not found`
    seen.add(phone)
    pins.set(n, pin || String(randomInt(1000, 10000)))
    rows.push({ row: n, name, phone, empId: empId || null, site: site ? siteBy.get(site.toLowerCase())?.name ?? site : null, shift: shift ? shiftBy.get(shift.toLowerCase())?.name ?? shift : null, pinGiven: Boolean(pin), error })
  })
  if (!rows.length) throw AppError.badRequest('No guards found below row 1', 'EMPTY_FILE')
  if (rows.length > IMPORT_MAX_ROWS) throw AppError.badRequest(`At most ${IMPORT_MAX_ROWS} guards per file`, 'TOO_MANY_ROWS')
  // Mobile numbers are login names across the whole platform: never say which agency has it.
  const used = new Set((await runUnscoped(() => User.find({ phone: { $in: rows.map((r) => r.phone) } }, { phone: 1 }).lean())).map((u) => u.phone))
  for (const r of rows) if (!r.error && used.has(r.phone)) r.error = 'This mobile number is already registered'
  return { rows, pins }
}

export const siteIdByName = async () => new Map((await Site.find({ status: 'active' }, { name: 1 }).lean()).map((s) => [s.name, s._id]))
export const shiftIdByName = async () => new Map((await Shift.find({}, { name: 1 }).lean()).map((s) => [s.name, s._id]))
