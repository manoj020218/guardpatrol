/** Distance in metres between two WGS-84 points (haversine). Same code on phone and server. */
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000
  const rad = (d: number) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Local calendar date (YYYY-MM-DD) of an instant in a site's time zone. A night shift belongs to the date it STARTS. */
export function localDate(at: Date, timeZone = 'Asia/Kolkata'): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
}

export type GpsFix = { lat: number; lng: number; acc: number; mock?: boolean }
export type GeoCheck = { ok: true; distanceM: number } | { ok: false; code: 'GPS_MOCK' | 'GPS_WEAK' | 'OUTSIDE_SITE'; distanceM: number }

/** Duty / scan location rule: no mock location, accuracy good enough, inside the radius. */
export function checkGeofence(fix: GpsFix, site: { lat: number; lng: number; radiusM: number; minAccuracyM: number }): GeoCheck {
  const d = Math.round(distanceM(fix, site))
  if (fix.mock) return { ok: false, code: 'GPS_MOCK', distanceM: d }
  if (fix.acc > site.minAccuracyM) return { ok: false, code: 'GPS_WEAK', distanceM: d }
  if (d > site.radiusM) return { ok: false, code: 'OUTSIDE_SITE', distanceM: d }
  return { ok: true, distanceM: d }
}
