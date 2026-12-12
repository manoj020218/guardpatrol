/** Indian mobile numbers are stored as the last 10 digits ("98290 11042", "+91-9829011042" → "9829011042"). */
export function normalizePhone(raw: string): string {
  const d = raw.replace(/\D/g, '')
  return d.length > 10 ? d.slice(-10) : d
}
export const isPhone = (s: string) => /^[6-9]\d{9}$/.test(normalizePhone(s))
