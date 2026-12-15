import { Router } from 'express'
import { computeSubscription } from '@jgp/shared'
import { Tenant } from '../models/Tenant'
import { authenticate, requirePermission } from '../middleware/auth'
import { env } from '../config/env'
import { logger } from '../config/logger'
import { countUsage } from '../services/usage.service'
import { asyncHandler } from '../utils/asyncHandler'
import { AppError } from '../utils/AppError'

/** For the dashboard banner and Subscription page. Never blocked, even when expired. */
export const subscriptionRouter = Router()

subscriptionRouter.get('/', authenticate, asyncHandler(async (req, res) => {
  const t = await Tenant.findById(req.user!.tenantId).lean()
  if (!t) throw AppError.notFound('Agency')
  const view = computeSubscription(t.subscription as Parameters<typeof computeSubscription>[0])
  // Start of the current trial / paid period, for the time bar.
  const sub = (t.subscription ?? {}) as { plan?: string; periodEndsAt?: Date; periodStartsAt?: Date }
  const startsAt = view.state === 'trial' || !sub.periodEndsAt ? (t as { createdAt?: Date }).createdAt ?? null : sub.periodStartsAt ?? null
  res.json({ ok: true, subscription: { ...view, plan: sub.plan ?? 'trial', startsAt: startsAt ? new Date(startsAt).toISOString() : null }, limits: t.limits, usage: await countUsage(String(t._id)), features: t.features })
}))

type BillingInvoice = { number: string; month: string; plan: string | null; cycle: string; amountPaise: number; guards: number; status: string; paidAt: string | null; reference: string | null; createdAt: string; payUrl: string | null }

/**
 * The agency's invoices and payments, read from the IOTSoft billing platform server-to-server,
 * so the admin sees their history here without a separate billing login. Agency admin only.
 */
subscriptionRouter.get('/billing', authenticate, requirePermission('tenant.manage'), asyncHandler(async (req, res) => {
  const t = await Tenant.findById(req.user!.tenantId, { billingClientId: 1 }).lean()
  if (!t?.billingClientId) { res.json({ ok: true, linked: false, invoices: [] }); return }
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 10_000)
  try {
    const r = await fetch(`${env.BILLING_BASE}/api/guardpatrol/account`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Bridge-Secret': env.BRIDGE_SECRET },
      body: JSON.stringify({ billingClientId: t.billingClientId }),
      signal: ctrl.signal,
    })
    if (!r.ok) throw new Error(`billing replied ${r.status}`)
    const body = await r.json() as { invoices?: BillingInvoice[] }
    res.json({ ok: true, linked: true, invoices: body.invoices ?? [] })
  } catch (err) {
    logger.warn({ err }, 'billing account read failed')
    res.json({ ok: true, linked: true, unavailable: true, invoices: [] })
  } finally { clearTimeout(timer) }
}))
