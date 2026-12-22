import QRCode from 'qrcode'
import { isStaleBuildError, reloadForUpdate } from './staleBuild'

export type LabelInput = { code: string; name: string; token: string; site: string; version: number }

/**
 * Checkpoint labels, A4 portrait, 2 × 4 = 8 per page (spec C2). Built in the browser with
 * jsPDF (same approach as QRunlock's print designer), so the server never makes PDFs.
 * Vector text + a 600 px QR (≈ 42 mm printed) scans from about 30–50 cm.
 */
export async function labelsPdf(labels: LabelInput[], agency: string): Promise<Blob> {
  let jsPDF: typeof import('jspdf').jsPDF
  try {
    ({ jsPDF } = await import('jspdf'))
  } catch (e) {
    // Page open since before an update: the old PDF file is gone. Reload to the new version.
    if (isStaleBuildError(e) && reloadForUpdate()) throw new Error('The app was updated. Reloading — tap Print again.')
    throw new Error('Could not load the PDF maker. Check the internet and try again.')
  }
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' })
  const W = 210, H = 297, M = 8, COLS = 2, ROWS = 4
  const cw = (W - 2 * M) / COLS, ch = (H - 2 * M) / ROWS
  const qrMm = 42
  for (let i = 0; i < labels.length; i++) {
    if (i > 0 && i % (COLS * ROWS) === 0) pdf.addPage()
    const l = labels[i]!
    const slot = i % (COLS * ROWS)
    const x = M + (slot % COLS) * cw + 2, y = M + Math.floor(slot / COLS) * ch + 2
    const w = cw - 4, h = ch - 4
    // card + cut guide
    pdf.setDrawColor(22, 35, 63); pdf.setLineWidth(0.6); pdf.roundedRect(x, y, w, h, 4, 4, 'S')
    // header
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(8.5); pdf.setTextColor(22, 35, 63)
    pdf.text('JENIX GUARD PATROL', x + 5, y + 7)
    pdf.setFillColor(22, 35, 63); pdf.roundedRect(x + w - 5 - (pdf.getTextWidth(l.code) + 5), y + 3, pdf.getTextWidth(l.code) + 5, 6, 1.2, 1.2, 'F')
    pdf.setTextColor(255, 255, 255); pdf.text(l.code, x + w - 5 - 2.5, y + 7.2, { align: 'right' })
    // QR
    const png = await QRCode.toDataURL(l.token, { errorCorrectionLevel: 'M', margin: 1, width: 600, color: { dark: '#16233F', light: '#FFFFFF' } })
    pdf.addImage(png, 'PNG', x + (w - qrMm) / 2, y + 10, qrMm, qrMm)
    // name + site
    pdf.setTextColor(22, 35, 63); pdf.setFontSize(11.5)
    pdf.text(pdf.splitTextToSize(l.name, w - 10).slice(0, 1), x + w / 2, y + 10 + qrMm + 6, { align: 'center' })
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.setTextColor(100, 116, 139)
    pdf.text(pdf.splitTextToSize(l.site, w - 10).slice(0, 1), x + w / 2, y + 10 + qrMm + 10.5, { align: 'center' })
    // footer
    pdf.setDrawColor(203, 213, 225); pdf.setLineWidth(0.2); pdf.setLineDashPattern([1, 1], 0)
    pdf.line(x + 5, y + h - 8, x + w - 5, y + h - 8); pdf.setLineDashPattern([], 0)
    pdf.setFontSize(6.8)
    pdf.text(`${agency} · Scan with the Guard Patrol app only${l.version > 1 ? ` · v${l.version}` : ''}`, x + w / 2, y + h - 4, { align: 'center', maxWidth: w - 8 })
  }
  return pdf.output('blob')
}

/** Phones (Android Chrome, iPhone Safari) can hand the PDF to WhatsApp, Gmail, printer apps… */
export function canShareFile(blob: Blob, filename: string): boolean {
  try {
    const file = new File([blob], filename, { type: 'application/pdf' })
    // Touch phones only: on a computer a direct download is simpler.
    const phone = window.matchMedia?.('(pointer: coarse)').matches ?? false
    return phone && typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })
  } catch {
    return false
  }
}

/** Opens the phone's share sheet. Must be called from a tap. Returns false if the user closed it. */
export async function shareFile(blob: Blob, filename: string, title: string): Promise<boolean> {
  const file = new File([blob], filename, { type: 'application/pdf' })
  try {
    await navigator.share({ files: [file], title, text: title })
    return true
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return false
    throw e
  }
}

export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
