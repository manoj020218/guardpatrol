import ExcelJS from 'exceljs'
import PDFDocument from 'pdfkit'
import type { Cell, ReportData } from './defs'

/** Report header colours offered in Settings (kit A11); anything else falls back to navy. */
export const REPORT_COLORS = ['#16233F', '#0F766E', '#7F1D1D'] as const
export type Brand = { agency: string; contactLine?: string | null; color?: string | null; logo?: Buffer | null }
export type Meta = { period: string; generated: string; site?: string | null }

const safeColor = (c?: string | null) => (c && (REPORT_COLORS as readonly string[]).includes(c) ? c : REPORT_COLORS[0])
const text = (v: Cell) => (v == null ? '' : String(v))

/** CSV with a BOM so Excel opens Hindi / ₹ correctly; formulas neutralised (cells starting with = + - @). */
export function toCsv(d: ReportData): Buffer {
  const esc = (v: Cell) => {
    let s = text(v)
    if (/^[=+\-@]/.test(s)) s = `'${s}`
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const lines = [d.columns.map((c) => esc(c.label)).join(','), ...d.rows.map((r) => d.columns.map((c) => esc(r[c.key] ?? null)).join(','))]
  return Buffer.from(`﻿${lines.join('\r\n')}\r\n`, 'utf8')
}

export async function toXlsx(d: ReportData, b: Brand, m: Meta): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Guard Patrol by Jenix'
  const ws = wb.addWorksheet(d.title.slice(0, 31).replace(/[\\/*?:[\]]/g, '-'))
  const color = safeColor(b.color).slice(1)
  ws.addRow([b.agency]).font = { bold: true, size: 13 }
  ws.addRow([`${d.title}${m.site ? ` · ${m.site}` : ''}`]).font = { bold: true, size: 12 }
  ws.addRow([`${m.period} · generated ${m.generated}`]).font = { color: { argb: 'FF64748B' } }
  ws.addRow(d.summary.map(([k, v]) => `${k}: ${text(v)}`))
  ws.addRow([])
  const head = ws.addRow(d.columns.map((c) => c.label))
  head.eachCell((cell) => { cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }; cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${color}` } } })
  for (const r of d.rows) ws.addRow(d.columns.map((c) => { const v = r[c.key]; return typeof v === 'number' ? v : text(v ?? null) }))
  d.columns.forEach((c, i) => {
    const col = ws.getColumn(i + 1)
    col.width = Math.min(48, Math.max(c.label.length, ...d.rows.slice(0, 300).map((r) => text(r[c.key] ?? null).length)) + 2)
    if (c.align === 'right') col.alignment = { horizontal: 'right' }
  })
  ws.views = [{ state: 'frozen', ySplit: 6 }]
  if (d.note) { ws.addRow([]); ws.addRow([d.note]).font = { italic: true, color: { argb: 'FF64748B' } } }
  return Buffer.from(await wb.xlsx.writeBuffer())
}

/** A4 landscape PDF in the kit A9 layout: coloured header band, summary figures, table, footer note. */
export function toPdf(d: ReportData, b: Brand, m: Meta): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 32, info: { Title: d.title, Author: b.agency, Creator: 'Guard Patrol by Jenix' } })
    const parts: Buffer[] = []
    doc.on('data', (x: Buffer) => parts.push(x))
    doc.on('end', () => resolve(Buffer.concat(parts)))
    doc.on('error', reject)
    const color = safeColor(b.color)
    const W = doc.page.width - 64
    const left = 32

    const header = () => {
      doc.rect(0, 0, doc.page.width, 64).fill(color)
      let x = left
      if (b.logo) { try { doc.image(b.logo, left, 12, { fit: [40, 40] }); x = left + 50 } catch { /* bad image: skip */ } }
      doc.fillColor('#FFFFFF').font('Helvetica').fontSize(9).text(b.agency + (b.contactLine ? ` · ${b.contactLine}` : ''), x, 14, { width: W - 200 - (x - left) })
      doc.font('Helvetica-Bold').fontSize(15).text(`${d.title}${m.site ? ` · ${m.site}` : ''}`, x, 28, { width: W - 200 - (x - left) })
      doc.font('Helvetica').fontSize(8.5).fillColor('#E2E8F0').text(`${m.period}\nGenerated ${m.generated}`, left + W - 200, 18, { width: 200, align: 'right' })
      doc.fillColor('#16233F')
      doc.y = 80
    }
    header()

    // summary figures
    if (d.summary.length) {
      const w = W / d.summary.length
      const y = doc.y
      d.summary.forEach(([k, v], i) => {
        doc.font('Helvetica-Bold').fontSize(16).fillColor('#16233F').text(text(v), left + i * w, y, { width: w, align: 'center' })
        doc.font('Helvetica').fontSize(8).fillColor('#64748B').text(k, left + i * w, y + 20, { width: w, align: 'center' })
      })
      doc.moveTo(left, y + 36).lineTo(left + W, y + 36).strokeColor('#E2E8F0').stroke()
      doc.y = y + 46
    }

    // table: widths from content length, at least a little room each
    const cols = d.columns
    const weight = cols.map((c) => Math.min(40, Math.max(c.label.length, ...d.rows.slice(0, 200).map((r) => text(r[c.key] ?? null).length), 4)))
    const sum = weight.reduce((a, x) => a + x, 0)
    const widths = weight.map((x) => (x / sum) * W)
    const drawHead = () => {
      const y = doc.y
      doc.rect(left, y, W, 18).fill('#F1F5F9')
      let x = left
      doc.font('Helvetica-Bold').fontSize(8).fillColor('#334155')
      cols.forEach((c, i) => { doc.text(c.label, x + 4, y + 5, { width: widths[i]! - 8, align: c.align === 'right' ? 'right' : 'left', lineBreak: false, ellipsis: true }); x += widths[i]! })
      doc.y = y + 20
    }
    drawHead()
    doc.font('Helvetica').fontSize(8).fillColor('#16233F')
    if (!d.rows.length) doc.fillColor('#64748B').text('No records in this period.', left + 4, doc.y + 4)
    for (const r of d.rows) {
      const h = Math.max(14, ...cols.map((c, i) => doc.heightOfString(text(r[c.key] ?? null), { width: widths[i]! - 8 }) + 6))
      if (doc.y + h > doc.page.height - 48) { doc.addPage(); header(); drawHead(); doc.font('Helvetica').fontSize(8).fillColor('#16233F') }
      const y = doc.y
      let x = left
      cols.forEach((c, i) => { doc.text(text(r[c.key] ?? null), x + 4, y + 3, { width: widths[i]! - 8, align: c.align === 'right' ? 'right' : 'left' }); x += widths[i]! })
      doc.moveTo(left, y + h).lineTo(left + W, y + h).strokeColor('#EEF1F7').stroke()
      doc.y = y + h
    }
    const foot = `${d.note ? `${d.note} ` : ''}Guard Patrol by Jenix · IOTSoft.in`
    doc.font('Helvetica').fontSize(7.5).fillColor('#64748B').text(foot, left, Math.min(doc.y + 10, doc.page.height - 44), { width: W })
    doc.end()
  })
}
