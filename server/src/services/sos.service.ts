import { EventEmitter } from 'node:events'
import { createHash } from 'node:crypto'
import { SOS_DEFAULTS, SOS_WAIT_SEC, sosRingsFor, sosText, type SosLevel } from '@jgp/shared'
import { runUnscoped, runWithTenant } from '../db/tenantContext'
import { logger } from '../config/logger'
import { Site } from '../models/Site'
import { Sos, Watcher } from '../models/Sos'
import { Tenant } from '../models/Tenant'
import { User } from '../models/User'

const id = (x: unknown) => String(x)

/**
 * In-process "something changed" signal per agency, so waiting alarm watchers answer at once (E1 < 5 s).
 * One API process today; with several, swap for Redis pub/sub here and nowhere else.
 */
const bus = new EventEmitter()
bus.setMaxListeners(0)
export const sosChanged = (tenantId: string) => bus.emit(`t:${tenantId}`)

/** Wait until something changes for this agency (SOS, wake request) or the time is up / the client went away. */
export function waitTenantChange(tenantId: string, ms: number, onClose: (fn: () => void) => void): Promise<void> {
  return new Promise<void>((resolve) => {
    const done = () => { clearTimeout(timer); bus.off(`t:${tenantId}`, done); resolve() }
    const timer = setTimeout(done, ms)
    bus.on(`t:${tenantId}`, done)
    onClose(done)
  })
}

export type Watching = { id: string; tenantId: string; role: 'agency_admin' | 'supervisor'; siteIds: string[] }
export type AlarmItem = { id: string; guardName: string; siteId: string; siteName: string; at: Date; level: number; lat: number | null; lng: number | null; acc: number | null; guardSafe: boolean }

/** Open SOS that should ring on this person's phone / screen right now. */
export async function alarmsFor(w: Watching): Promise<AlarmItem[]> {
  return runWithTenant(w.tenantId, async () => {
    const open = await Sos.find({ status: 'open', ...(w.role === 'agency_admin' ? {} : { siteId: { $in: w.siteIds } }) }).sort({ receivedAt: 1 }).lean()
    if (!open.length) return []
    const siteIds = [...new Set(open.map((s) => id(s.siteId)))]
    const [sites, sups] = await Promise.all([
      Site.find({ _id: { $in: siteIds } }, { name: 1 }).lean(),
      w.role === 'agency_admin' ? User.find({ role: 'supervisor', status: 'active', siteIds: { $in: siteIds } }, { siteIds: 1 }).lean() : Promise.resolve([]),
    ])
    const hasSup = (siteId: string) => sups.some((u) => (u.siteIds ?? []).map(String).includes(siteId))
    return open
      .filter((s) => sosRingsFor(w.role, (s.level ?? 0) as SosLevel, w.role === 'supervisor' || hasSup(id(s.siteId))))
      .map((s) => ({
        id: id(s._id), guardName: s.guardName ?? '', siteId: id(s.siteId), siteName: sites.find((x) => id(x._id) === id(s.siteId))?.name ?? '',
        at: s.at, level: s.level ?? 0, lat: s.lat ?? null, lng: s.lng ?? null, acc: s.acc ?? null, guardSafe: Boolean(s.guardSafeAt),
      }))
  })
}

const etagOf = (a: AlarmItem[]) => createHash('sha1').update(a.map((x) => `${x.id}:${x.level}:${x.lat ?? ''}:${x.guardSafe ? 1 : 0}`).join('|')).digest('base64url').slice(0, 16)

/**
 * Long-poll: answers at once when the alarm list differs from `etag`, else waits for a change
 * (or SOS_WAIT_SEC). Marks SOS as delivered the first time a watcher gets them (guard sees "delivered").
 */
export async function waitAlarms(w: Watching, etag: string | undefined, signal: { closed: boolean; onClose: (fn: () => void) => void }, waitSec = SOS_WAIT_SEC) {
  let alarms = await alarmsFor(w)
  if (etag && etagOf(alarms) === etag) {
    await new Promise<void>((resolve) => {
      const done = () => { clearTimeout(timer); bus.off(`t:${w.tenantId}`, done); resolve() }
      const timer = setTimeout(done, waitSec * 1000)
      bus.on(`t:${w.tenantId}`, done)
      signal.onClose(done)
    })
    if (signal.closed) return null
    alarms = await alarmsFor(w)
  }
  const fresh = alarms.map((a) => a.id)
  if (fresh.length) {
    const now = new Date()
    await runWithTenant(w.tenantId, () => Sos.updateMany({ _id: { $in: fresh }, deliveredAt: null }, { $set: { deliveredAt: now }, $push: { events: { kind: 'delivered', at: now } } }))
  }
  return { etag: etagOf(alarms), alarms }
}

/* ───────────── WhatsApp (billing whatsapp-service, same server: POST /send {phone, message}) ───────────── */

const waPhone = (p: string) => { const d = p.replace(/\D/g, ''); return d.length === 10 ? `91${d}` : d }

/** Best effort, never throws. WA_URL unset → nothing sent (dev / tests). */
export async function sendWhatsApp(phones: string[], message: string): Promise<{ sent: number; failed: number; off: boolean }> {
  const base = process.env.WA_URL
  if (!base) return { sent: 0, failed: 0, off: true }
  let sent = 0
  let failed = 0
  for (const phone of [...new Set(phones.filter(Boolean).map(waPhone))]) {
    try {
      const r = await fetch(`${base.replace(/\/$/, '')}/send`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone, message }), signal: AbortSignal.timeout(8000) })
      if (r.ok) sent++
      else failed++
    } catch { failed++ }
  }
  return { sent, failed, off: false }
}

/* ───────────── Escalation (E3) ───────────── */

/**
 * Not acknowledged after sosAdminAfterSec → level 1: agency admins' phones ring too + WhatsApp to them and the
 * site supervisors. After sosClientAfterSec (if the agency turned it on) → level 2: WhatsApp to the client's users.
 * Each step is claimed with a conditional update, so two job runs never send twice.
 */
export async function escalateSos(now = new Date()): Promise<number> {
  const open = await runUnscoped(() => Sos.find({ status: 'open', level: { $lt: 2 } }).lean())
  let moved = 0
  for (const s of open) {
    const tenantId = id(s.tenantId)
    await runWithTenant(tenantId, async () => {
      const t = await Tenant.findById(tenantId, { settings: 1 }).lean()
      const st = (t?.settings ?? {}) as { sosAdminAfterSec?: number; sosClientAfterSec?: number; sosToClient?: boolean; backupChannel?: string }
      const age = (now.getTime() - s.receivedAt.getTime()) / 1000
      const level = (s.level ?? 0) as SosLevel
      let next: SosLevel | null = null
      if (level === 0 && age >= (st.sosAdminAfterSec ?? SOS_DEFAULTS.adminAfterSec)) next = 1
      else if (level === 1 && st.sosToClient && age >= (st.sosClientAfterSec ?? SOS_DEFAULTS.clientAfterSec)) next = 2
      if (next == null) return
      const claimed = await Sos.findOneAndUpdate({ _id: s._id, status: 'open', level }, { $set: { level: next }, $push: { events: { kind: next === 1 ? 'escalated_admin' : 'escalated_client', at: now } } }, { new: true }).lean()
      if (!claimed) return
      moved++
      sosChanged(tenantId)
      if (st.backupChannel === 'none') return
      const people = next === 1
        ? await User.find({ status: 'active', $or: [{ role: 'agency_admin' }, { role: 'supervisor', siteIds: s.siteId }] }, { phone: 1 }).lean()
        : await User.find({ status: 'active', role: 'client', siteIds: s.siteId }, { phone: 1 }).lean()
      const site = await Site.findById(s.siteId, { name: 1 }).lean()
      const r = await sendWhatsApp(people.map((p) => p.phone ?? ''), sosText({ guardName: s.guardName ?? '', siteName: site?.name ?? '', at: s.at, lat: s.lat, lng: s.lng, level: next }))
      const note = r.off ? 'WhatsApp not set up on this server' : `WhatsApp sent to ${r.sent}${r.failed ? `, failed ${r.failed}` : ''}${people.some((p) => !p.phone) ? ' (some people have no mobile number)' : ''}`
      await Sos.updateOne({ _id: s._id }, { $push: { events: { kind: 'whatsapp', at: new Date(), note } } })
    })
  }
  return moved
}

export function startSosJob(everyMs = 10_000): () => void {
  let busy = false
  const timer = setInterval(() => {
    if (busy) return
    busy = true
    escalateSos().catch((err) => logger.error({ err }, 'sos escalation failed')).finally(() => { busy = false })
  }, everyMs)
  return () => clearInterval(timer)
}

/* ───────────── Alarm phone offline → WhatsApp at once ───────────── */

/** An alarm phone that has not asked /sos/wait for this long is treated as off (closed app, Xiaomi autostart block, no data). */
export const WATCH_STALE_MS = 90_000

/**
 * Right after an SOS: the people whose phone should ring now (level 0 = site supervisors, or the admins when the site
 * has none) but whose alarm phone has not checked in recently get the WhatsApp straight away instead of after the
 * escalation delay. Best effort, never throws; the SOS history shows what was sent.
 */
export async function wakeOfflineResponders(tenantId: string, sosId: string, now = new Date()): Promise<{ offline: number; sent: number }> {
  try {
    return await runWithTenant(tenantId, async () => {
      const s = await Sos.findById(sosId).lean()
      if (!s) return { offline: 0, sent: 0 }
      const t = await Tenant.findById(tenantId, { settings: 1 }).lean()
      if ((t?.settings as { backupChannel?: string } | undefined)?.backupChannel === 'none') return { offline: 0, sent: 0 }
      const sups = await User.find({ status: 'active', role: 'supervisor', siteIds: s.siteId }, { phone: 1, name: 1 }).lean()
      const people = sups.length ? sups : await User.find({ status: 'active', role: 'agency_admin' }, { phone: 1, name: 1 }).lean()
      const fresh = new Set((await Watcher.find({ userId: { $in: people.map((p) => p._id) }, revokedAt: null, lastSeenAt: { $gte: new Date(now.getTime() - WATCH_STALE_MS) } }, { userId: 1 }).lean()).map((w) => id(w.userId)))
      const off = people.filter((p) => !fresh.has(id(p._id)))
      if (!off.length) return { offline: 0, sent: 0 }
      const site = await Site.findById(s.siteId, { name: 1 }).lean()
      const text = `${sosText({ guardName: s.guardName ?? '', siteName: site?.name ?? '', at: s.at, lat: s.lat, lng: s.lng, level: 0 })}\n\n(Your Guard Patrol alarm phone is not connected — open the app.)`
      const r = await sendWhatsApp(off.map((p) => p.phone ?? ''), text)
      const note = r.off ? 'Alarm phone offline; WhatsApp not set up on this server' : `Alarm phone offline for ${off.map((p) => p.name).join(', ')}: WhatsApp sent to ${r.sent}${r.failed ? `, failed ${r.failed}` : ''}`
      await Sos.updateOne({ _id: s._id }, { $push: { events: { kind: 'whatsapp', at: new Date(), note } } })
      return { offline: off.length, sent: r.sent }
    })
  } catch (err) {
    logger.error({ err }, 'wake offline responders failed')
    return { offline: 0, sent: 0 }
  }
}
