import { createHash } from 'node:crypto'
import { isOpen } from '@jgp/shared'
import { runUnscoped, runWithTenant } from '../db/tenantContext'
import { logger } from '../config/logger'
import { Alert } from '../models/Alert'
import { Attendance } from '../models/Attendance'
import { Round } from '../models/Round'
import { Tenant } from '../models/Tenant'
import { User } from '../models/User'
import { sendWhatsApp } from './sos.service'

const id = (x: unknown) => String(x)
const MIN = 60_000
const hm = (d: Date) => d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' })

export type Ring = { id: string; reason: 'supervisor' | 'round_due' | 'idle'; text: string; next: { code: string; name: string } | null; by: string | null }

async function settings(tenantId: string) {
  const t = await Tenant.findById(tenantId, { settings: 1 }).lean()
  const s = (t?.settings ?? {}) as { wakeAfterMin?: number; phoneOffAfterMin?: number; backupChannel?: string }
  return { wakeAfterMin: s.wakeAfterMin ?? 10, phoneOffAfterMin: s.phoneOffAfterMin ?? 10, backupChannel: s.backupChannel ?? 'whatsapp' }
}

/**
 * Should this guard's phone ring now? (inside the tenant)
 * - the supervisor pressed "Wake guard" and the guard has not answered since;
 * - an open round has had no scan for wakeAfterMin (counted from due time / last scan / check-in, whichever is latest),
 *   and the guard did not press "I'm awake" in the last wakeAfterMin.
 */
export async function ringFor(att: Record<string, any>, now: Date): Promise<Ring | null> {
  const awake: Date | undefined = att.wake?.awakeAt
  const req: Date | undefined = att.wake?.requestAt
  if (req && (!awake || awake < req)) {
    return { id: `sup:${req.getTime()}`, reason: 'supervisor', text: `${att.wake?.requestByName ?? 'Supervisor'} is calling you. Answer now.`, next: null, by: att.wake?.requestByName ?? null }
  }
  const { wakeAfterMin } = await settings(id(att.tenantId))
  if (!wakeAfterMin) return null
  const rounds = await Round.find({ siteId: att.siteId, dueAt: { $lte: now }, endsAt: { $gte: now }, status: { $in: ['scheduled', 'in_progress'] } }).sort({ dueAt: 1 }).lean()
  for (const r of rounds) {
    if (!isOpen({ dueAt: r.dueAt, graceMin: r.graceMin ?? 0, maxMin: r.maxMin ?? 0 }, now)) continue
    const verified = new Set((r.verified ?? []).map(id))
    const left = (r.stops ?? []).filter((s: any) => s.mandatory !== false && !verified.has(id(s.checkpointId)))
    if (!left.length) continue
    const base = Math.max(r.dueAt.getTime(), r.lastScanAt?.getTime() ?? 0, att.in?.at?.getTime() ?? 0)
    if (now.getTime() - base < wakeAfterMin * MIN) continue
    if (awake && now.getTime() - awake.getTime() < wakeAfterMin * MIN) continue
    const next = left[0] as { code: string; name: string }
    return {
      id: `round:${id(r._id)}:${base}`, reason: r.status === 'scheduled' ? 'round_due' : 'idle',
      text: r.status === 'scheduled' ? `Round due — start now. First: ${next.code} ${next.name}` : `No scan for ${Math.round((now.getTime() - base) / MIN)} min. Next: ${next.code} ${next.name}`,
      next: { code: next.code, name: next.name }, by: null,
    }
  }
  return null
}

export const ringEtag = (r: Ring | null) => createHash('sha1').update(r ? r.id : 'none').digest('base64url').slice(0, 12)

/** First time a ring id is seen: an alert for the supervisor (evidence for disputes) — once per ring. */
export async function noteRing(att: Record<string, any>, r: Ring | null, now: Date) {
  if (!r || att.wake?.lastRingId === r.id) return
  const claimed = await Attendance.updateOne({ _id: att._id, 'wake.lastRingId': { $ne: r.id } }, { $set: { 'wake.lastRingId': r.id } })
  if (!claimed.modifiedCount || r.reason === 'supervisor') return
  await Alert.create({ siteId: att.siteId, kind: 'wake', attendanceId: att._id, at: now, text: `${att.guardName}: ${r.reason === 'round_due' ? 'round not started' : 'no checkpoint scanned'} — phone alarm rang at ${hm(now)}` })
}

/** Phone contact: remember it, and if an "unreachable" alert was raised, say it came back. */
export async function phoneSeen(att: Record<string, any>, now: Date) {
  const set: Record<string, unknown> = { 'phone.seenAt': now }
  if (att.phone?.alertAt) {
    set['phone.alertAt'] = null
    set['phone.offAt'] = null
    if (att.phone.alertId) await Alert.updateOne({ _id: att.phone.alertId }, [{ $set: { text: { $concat: ['$text', ` · back online ${hm(now)}`] } } }])
  }
  await Attendance.updateOne({ _id: att._id }, { $set: set })
}

/** Phone said it is being switched off: tell the supervisor at once. */
export async function phoneShutdown(att: Record<string, any>, now: Date) {
  if (att.phone?.alertAt) return
  const a = await Alert.create({ siteId: att.siteId, kind: 'phone_off', attendanceId: att._id, at: now, text: `${att.guardName} switched the phone off at ${hm(now)} while on duty` })
  await Attendance.updateOne({ _id: att._id }, { $set: { 'phone.offAt': now, 'phone.alertAt': now, 'phone.alertId': a._id } })
  await whatsappSupervisors(id(att.tenantId), att.siteId, `⚠️ ${att.guardName} switched the phone off at ${hm(now)} while on duty.`)
}

async function whatsappSupervisors(tenantId: string, siteId: unknown, text: string) {
  const st = await settings(tenantId)
  if (st.backupChannel === 'none') return
  const sups = await User.find({ status: 'active', role: 'supervisor', siteIds: siteId }, { phone: 1 }).lean()
  await sendWhatsApp(sups.map((u) => u.phone ?? ''), text)
}

/**
 * Every on-duty guard whose phone service has been silent for phoneOffAfterMin → one alert (+ WhatsApp).
 * Only guards whose phone has ever reported (older app versions never raise false alerts).
 */
export async function checkPhones(now = new Date()): Promise<number> {
  const silent = await runUnscoped(() => Attendance.find({ status: 'on_duty', 'phone.seenAt': { $lt: new Date(now.getTime() - 3 * MIN) }, $or: [{ 'phone.alertAt': null }, { 'phone.alertAt': { $exists: false } }] }).lean())
  let raised = 0
  for (const att of silent) {
    const tenantId = id(att.tenantId)
    await runWithTenant(tenantId, async () => {
      const { phoneOffAfterMin } = await settings(tenantId)
      const seen = att.phone!.seenAt!
      if (now.getTime() - seen.getTime() < phoneOffAfterMin * MIN) return
      const claimed = await Attendance.findOneAndUpdate({ _id: att._id, $or: [{ 'phone.alertAt': null }, { 'phone.alertAt': { $exists: false } }] }, { $set: { 'phone.alertAt': now } })
      if (!claimed) return
      raised++
      const a = await Alert.create({ siteId: att.siteId, kind: 'phone_off', attendanceId: att._id, at: now, text: `${att.guardName}'s phone not reachable since ${hm(seen)} (switched off or no network)` })
      await Attendance.updateOne({ _id: att._id }, { $set: { 'phone.alertId': a._id } })
      await whatsappSupervisors(tenantId, att.siteId, `⚠️ ${att.guardName}'s phone is not reachable since ${hm(seen)} while on duty (switched off or no network).`)
    })
  }
  return raised
}

export function startPhoneJob(everyMs = 60_000): () => void {
  let busy = false
  const timer = setInterval(() => {
    if (busy) return
    busy = true
    checkPhones().catch((err) => logger.error({ err }, 'phone watch failed')).finally(() => { busy = false })
  }, everyMs)
  return () => clearInterval(timer)
}
