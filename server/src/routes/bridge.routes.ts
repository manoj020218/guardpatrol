import { Router } from 'express'
import { z } from 'zod'
import { TRIAL_DAYS, TRIAL_LIMITS } from '@jgp/shared'
import { Tenant } from '../models/Tenant'
import { User } from '../models/User'
import { runUnscoped, runWithTenant } from '../db/tenantContext'
import { bridgeAuth } from '../middleware/bridgeAuth'
import { validateBody } from '../middleware/validate'
import { hashSecret, tempPassword } from '../services/auth.service'
import { audit } from '../services/audit.service'
import { asyncHandler } from '../utils/asyncHandler'
import { AppError } from '../utils/AppError'
import { normalizePhone } from '../utils/phone'
import { env } from '../config/env'
import { logger } from '../config/logger'
import { sendWelcome } from '../services/welcome.service'

/** Calls from the iotsoft.in billing platform only (X-Bridge-Secret). FireGuard pattern. */
export const bridgeRouter = Router()
bridgeRouter.use(bridgeAuth)

const provisionBody = z.object({
  orgName: z.string().trim().min(2).max(120),
  city: z.string().trim().max(80).optional(),
  adminName: z.string().trim().min(2).max(100),
  adminEmail: z.string().trim().toLowerCase().email(),
  adminPhone: z.string().trim().max(20).optional(),
  billingClientId: z.string().trim().min(1).max(64),
  trialDays: z.number().int().min(1).max(365).optional(),
})

/** Signup on billing → new agency in trial + its first admin with a temporary password. */
bridgeRouter.post('/provision', validateBody(provisionBody), asyncHandler(async (req, res) => {
  const b = req.body as z.infer<typeof provisionBody>
  const phone = b.adminPhone ? normalizePhone(b.adminPhone) : undefined
  const clash = await runUnscoped(() => User.findOne({ $or: [{ email: b.adminEmail }, ...(phone ? [{ phone }] : [])] }, { _id: 1 }).lean())
  if (clash) throw AppError.conflict('An account with this email or mobile already exists', 'ACCOUNT_EXISTS')
  if (await Tenant.exists({ billingClientId: b.billingClientId })) throw AppError.conflict('This billing client is already provisioned', 'ALREADY_PROVISIONED')

  const trialEndsAt = new Date(Date.now() + (b.trialDays ?? TRIAL_DAYS) * 86_400_000)
  const tenant = await Tenant.create({
    name: b.orgName, city: b.city, contact: { name: b.adminName, phone, email: b.adminEmail }, billingClientId: b.billingClientId,
    createdVia: 'signup', subscription: { status: 'trial', plan: 'trial', trialEndsAt }, limits: TRIAL_LIMITS,
  })
  const tenantId = String(tenant._id)
  const password = tempPassword()
  try {
    await runWithTenant(tenantId, async () => {
      const admin = await User.create({ role: 'agency_admin', name: b.adminName, email: b.adminEmail, phone, passwordHash: await hashSecret(password), mustChangePassword: true })
      await audit(null, { tenantId, action: 'tenant.provisioned', targetType: 'user', targetId: String(admin._id), actorLabel: 'billing', meta: { billingClientId: b.billingClientId, trialEndsAt } })
    })
  } catch (err) {
    // Never leave a half-created agency behind.
    await Tenant.deleteOne({ _id: tenant._id }).catch((e) => logger.error({ e }, 'provision rollback failed'))
    throw err
  }
  res.status(201).json({ ok: true, tenantId, adminEmail: b.adminEmail, tempPassword: password, loginUrl: env.APP_LOGIN_URL, trialEndsAt: trialEndsAt.toISOString() })
  void sendWelcome({ name: b.adminName, org: b.orgName, email: b.adminEmail, phone, password, trialEndsAt })
}))

const subBody = z.object({
  billingClientId: z.string().trim().min(1).max(64),
  status: z.enum(['trial', 'active', 'suspended', 'expired']).optional(),
  plan: z.string().trim().max(40).optional(),
  trialEndsAt: z.coerce.date().optional(),
  periodEndsAt: z.coerce.date().optional(),
  graceDays: z.number().int().min(0).max(90).optional(),
  limits: z.object({ guards: z.number().int().min(0), sites: z.number().int().min(0), admins: z.number().int().min(0), checkpoints: z.number().int().min(0) }).partial().optional(),
  features: z.array(z.string().max(40)).max(50).optional(),
})

/** Billing tells us about payment / extension / suspension. Only the given fields change. */
bridgeRouter.post('/subscription', validateBody(subBody), asyncHandler(async (req, res) => {
  const b = req.body as z.infer<typeof subBody>
  const set: Record<string, unknown> = {}
  for (const k of ['status', 'plan', 'trialEndsAt', 'periodEndsAt', 'graceDays'] as const) if (b[k] !== undefined) set[`subscription.${k}`] = b[k]
  for (const [k, v] of Object.entries(b.limits ?? {})) set[`limits.${k}`] = v
  if (b.features) set.features = b.features
  if (b.periodEndsAt) {
    const cur = await Tenant.findOne({ billingClientId: b.billingClientId }, { 'subscription.periodEndsAt': 1 }).lean()
    if (!cur?.subscription?.periodEndsAt || +cur.subscription.periodEndsAt !== +b.periodEndsAt) set['subscription.periodStartsAt'] = new Date()
  }
  const t = await Tenant.findOneAndUpdate({ billingClientId: b.billingClientId }, { $set: set }, { new: true }).lean()
  if (!t) throw AppError.notFound('Agency for this billing client')
  const tenantId = String(t._id)
  await runWithTenant(tenantId, () => audit(null, { tenantId, action: 'subscription.updated', actorLabel: 'billing', meta: set }))
  res.json({ ok: true, tenantId, subscription: t.subscription, limits: t.limits })
}))
