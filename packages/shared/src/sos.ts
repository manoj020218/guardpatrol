/** SOS (spec E1–E4) and duty handover — rules shared by server, web and phone. */
export const SOS_STATES = ['open', 'acknowledged', 'resolved'] as const
export type SosState = (typeof SOS_STATES)[number]

/** Escalation levels: 0 site supervisors ring · 1 agency admins too (+ WhatsApp) · 2 client told (if enabled). */
export type SosLevel = 0 | 1 | 2
export const SOS_DEFAULTS = { adminAfterSec: 120, clientAfterSec: 300 } as const
/** Long-poll for alarm watchers (phone service and web): the server answers at once on change, else after this. */
export const SOS_WAIT_SEC = 25

/** Who rings: supervisors of the site from the start; agency admins once escalated (or when the site has no supervisor). */
export function sosRingsFor(role: 'agency_admin' | 'supervisor', level: SosLevel, siteHasSupervisor: boolean): boolean {
  return role === 'supervisor' || level >= 1 || !siteHasSupervisor
}

export const HANDOVER_CHECKLIST = ['keysHanded', 'registerSigned', 'torch', 'uniform'] as const
export type HandoverItem = (typeof HANDOVER_CHECKLIST)[number]

/** WhatsApp text (server escalation and the guard's own WhatsApp button). */
export function sosText(o: { guardName: string; siteName: string; at: Date | string; lat?: number | null; lng?: number | null; level?: SosLevel }): string {
  const t = new Date(o.at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' })
  const map = o.lat != null && o.lng != null ? `\nhttps://maps.google.com/?q=${o.lat.toFixed(5)},${o.lng.toFixed(5)}` : ''
  const head = o.level === 2 ? 'SOS — still not acknowledged' : o.level === 1 ? 'SOS — not acknowledged in 2 min' : 'SOS'
  return `🚨 ${head}\n${o.guardName} · ${o.siteName} · ${t}${map}`
}
