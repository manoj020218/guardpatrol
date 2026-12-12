import { Tenant } from '../models/Tenant'
import { runUnscoped } from '../db/tenantContext'
import { env } from '../config/env'
import { logger } from '../config/logger'
import { countUsage } from './usage.service'

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number }>

/**
 * Daily: active guards per agency → billing platform (POST {BILLING_BASE}/api/guardpatrol/usage).
 * Best-effort: one agency failing never stops the others, and nothing ever throws out of here.
 */
export async function reportUsage(fetchImpl: FetchLike = fetch as unknown as FetchLike): Promise<{ sent: number; failed: number }> {
  let sent = 0
  let failed = 0
  const tenants = await runUnscoped(() => Tenant.find({ billingClientId: { $exists: true, $ne: null } }, { billingClientId: 1 }).lean())
  for (const t of tenants) {
    try {
      const usage = await countUsage(String(t._id))
      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), 10_000)
      const r = await fetchImpl(`${env.BILLING_BASE}/api/guardpatrol/usage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Bridge-Secret': env.BRIDGE_SECRET },
        body: JSON.stringify({ billingClientId: t.billingClientId, tenantId: String(t._id), activeGuards: usage.guards, admins: usage.admins, at: new Date().toISOString() }),
        signal: ctrl.signal,
      }).finally(() => clearTimeout(timer))
      if (!r.ok) throw new Error(`billing replied ${r.status}`)
      await runUnscoped(() => Tenant.updateOne({ _id: t._id }, { lastUsageReportAt: new Date() }))
      sent++
    } catch (err) {
      failed++
      logger.warn({ err, tenantId: String(t._id) }, 'usage report failed (will retry next cycle)')
    }
  }
  return { sent, failed }
}

export function startUsageReporter(): () => void {
  if (!env.USAGE_REPORT_HOURS) return () => undefined
  const run = () => void reportUsage().catch((err) => logger.error({ err }, 'usage reporter crashed'))
  const first = setTimeout(run, 60_000)
  const every = setInterval(run, env.USAGE_REPORT_HOURS * 3_600_000)
  return () => {
    clearTimeout(first)
    clearInterval(every)
  }
}
