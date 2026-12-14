import { addDays, localParts } from '@jgp/shared'
import { runUnscoped, runWithTenant } from '../db/tenantContext'
import { logger } from '../config/logger'
import { ReportSchedule } from '../models/ReportSchedule'
import { Tenant } from '../models/Tenant'
import { DEFAULT_TZ } from '../services/month.service'
import { mailReady, sendMail } from '../services/mail.service'
import { reportByKey } from './defs'
import { runReport } from './run'

/** The period a schedule should send at `now` (null = not due yet): weekly → last 7 days, monthly → last month. */
export function duePeriod(s: { frequency: string; weekday: number; hour: number; lastPeriod?: string | null }, now: Date): { from: string; to: string; key: string } | null {
  const { date, time } = localParts(now, DEFAULT_TZ)
  if (Number(time.slice(0, 2)) < s.hour) return null
  if (s.frequency === 'monthly') {
    // sent once for the previous month, from the 1st at `hour` (a missed day catches up the next run)
    const prev = addDays(`${date.slice(0, 7)}-01`, -1)
    const key = prev.slice(0, 7)
    if (s.lastPeriod === key) return null
    return { from: `${key}-01`, to: prev, key }
  }
  const dow = new Date(`${date}T12:00:00Z`).getUTCDay()
  const back = (dow - s.weekday + 7) % 7 // days since the last send day
  const sendDay = addDays(date, -back)
  const key = sendDay
  if (s.lastPeriod === key) return null
  return { from: addDays(sendDay, -7), to: addDays(sendDay, -1), key }
}

/** Send one schedule now (job or "send now"). Records the result on the schedule. */
export async function sendSchedule(s: Record<string, any>, period: { from: string; to: string; key: string }) {
  const tenantId = String(s.tenantId)
  const def = reportByKey(s.reportKey)
  try {
    if (!def) throw new Error('Unknown report')
    if (!mailReady()) throw new Error('Email is not set up on the server yet')
    const r = await runReport(tenantId, s.reportKey, { from: period.from, to: period.to, siteIds: s.siteId ? [String(s.siteId)] : null, format: 'pdf' })
    const t = await Tenant.findById(tenantId, { name: 1 }).lean()
    await sendMail({
      to: s.recipients, subject: `${def.title}${r.meta.site ? ` · ${r.meta.site}` : ''} · ${r.meta.period}`,
      text: `${def.title}${r.meta.site ? ` for ${r.meta.site}` : ''}, ${r.meta.period}.\n\n${r.data.summary.map(([k, v]) => `${k}: ${v ?? '—'}`).join('\n')}\n\nThe full report is attached (PDF).\n\n${t?.name ?? ''} · sent by Jenix Guard Patrol`,
      attachments: [{ filename: r.file!.name, content: r.file!.body, contentType: 'application/pdf' }],
    })
    await ReportSchedule.updateOne({ _id: s._id }, { $set: { lastPeriod: period.key, lastSentAt: new Date(), lastError: null } })
    return { ok: true as const }
  } catch (err) {
    const message = (err as Error).message.slice(0, 200)
    await ReportSchedule.updateOne({ _id: s._id }, { $set: { lastError: message } })
    return { ok: false as const, error: message }
  }
}

export async function scheduleTick(now = new Date()): Promise<number> {
  const all = await runUnscoped(() => ReportSchedule.find({ active: true }).lean())
  let sent = 0
  for (const s of all) {
    const p = duePeriod(s, now)
    if (!p) continue
    if (s.frequency === 'weekly' && localParts(now, DEFAULT_TZ).date !== p.key) continue // only on the day itself; missed days wait for next week
    const r = await runWithTenant(String(s.tenantId), () => sendSchedule(s, p))
    if (r.ok) sent++
  }
  return sent
}

export function startScheduleJob(everyMs = 10 * 60_000): () => void {
  let busy = false
  const timer = setInterval(() => {
    if (busy) return
    busy = true
    scheduleTick().catch((err) => logger.error({ err }, 'report schedule job failed')).finally(() => { busy = false })
  }, everyMs)
  return () => clearInterval(timer)
}
