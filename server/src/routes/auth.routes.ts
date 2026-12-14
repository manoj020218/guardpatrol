import { requestNewDevice } from './review.routes'
import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { z } from 'zod'
import { User } from '../models/User'
import { Tenant } from '../models/Tenant'
import { Device } from '../models/Device'
import { runUnscoped, runWithTenant } from '../db/tenantContext'
import { authenticate } from '../middleware/auth'
import { validateBody } from '../middleware/validate'
import { closeSession, hashSecret, openSession, rotateSession, signAccess, verifySecret } from '../services/auth.service'
import { audit } from '../services/audit.service'
import { asyncHandler } from '../utils/asyncHandler'
import { AppError } from '../utils/AppError'
import { isPhone, normalizePhone } from '../utils/phone'
import { env } from '../config/env'
import type { Role } from '@jgp/shared'

export const authRouter = Router()

const loginLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 20, standardHeaders: true, legacyHeaders: false, skip: () => env.NODE_ENV === 'test' })

const loginBody = z.object({
  login: z.string().trim().min(3).max(120),
  password: z.string().min(1).max(200).optional(),
  pin: z.string().regex(/^\d{4,6}$/).optional(),
  deviceUid: z.string().trim().min(8).max(120).optional(),
  deviceModel: z.string().trim().max(120).optional(),
}).refine((b) => b.password || b.pin, { message: 'Password or PIN required' })

const FAIL = () => AppError.unauthorized('Wrong login or password', 'LOGIN_FAILED')

authRouter.post('/login', loginLimiter, validateBody(loginBody), asyncHandler(async (req, res) => {
  const { login, password, pin, deviceUid, deviceModel } = req.body as z.infer<typeof loginBody>
  const filter = login.includes('@') ? { email: login.toLowerCase() } : isPhone(login) ? { phone: normalizePhone(login) } : null
  if (!filter) throw FAIL()
  const user = await runUnscoped(() => User.findOne(filter).select('+passwordHash +pinHash'))
  if (!user || user.status !== 'active') throw FAIL()
  const ok = pin ? user.role === 'guard' && (await verifySecret(pin, user.pinHash)) : await verifySecret(password ?? '', user.passwordHash)
  const tenantId = String(user.tenantId)
  if (!ok) {
    await runWithTenant(tenantId, () => audit(req, { tenantId, action: 'auth.login_failed', targetType: 'user', targetId: String(user._id), actorLabel: login }))
    throw FAIL()
  }
  if (user.role === 'guard') {
    // One phone per guard (spec B3): first PIN login binds it, any other phone is refused until an admin allows a new one.
    if (!deviceUid) throw AppError.badRequest('Use the Guard Patrol phone app', 'DEVICE_REQUIRED')
    await runWithTenant(tenantId, async () => {
      const bound = await Device.findOne({ userId: user._id, active: true }).lean()
      if (!bound) {
        await Device.create({ userId: user._id, deviceUid, model: deviceModel })
        await audit(req, { tenantId, action: 'device.bound', targetType: 'user', targetId: String(user._id), actorLabel: user.name, meta: { deviceUid, deviceModel } })
      } else if (bound.deviceUid !== deviceUid && user.reviewMode) {
        // Play review account: several reviewers on different phones; move the binding instead of asking an admin.
        await Device.updateOne({ _id: bound._id }, { $set: { active: false } })
        await Device.create({ userId: user._id, deviceUid, model: deviceModel })
        await audit(req, { tenantId, action: 'device.bound', targetType: 'user', targetId: String(user._id), actorLabel: user.name, meta: { deviceUid, deviceModel, reviewMode: true } })
      } else if (bound.deviceUid !== deviceUid) {
        await audit(req, { tenantId, action: 'device.refused', targetType: 'user', targetId: String(user._id), actorLabel: user.name, meta: { deviceUid, deviceModel } })
        // D5: NEW_DEVICE goes to the admin's review queue; the guard logs in again once it is approved.
        const state = await requestNewDevice(user, deviceUid, deviceModel, bound.model ?? undefined)
        if (state === 'rejected') throw AppError.forbidden('This phone was not approved. Use your registered phone or ask your agency.', 'DEVICE_NOT_ALLOWED')
        throw AppError.forbidden('New phone: request sent to your agency. Log in again after it is approved.', 'DEVICE_PENDING')
      }
    })
  }
  const refreshToken = await openSession(tenantId, String(user._id), deviceUid, req.headers['user-agent'])
  const tenant = await Tenant.findById(tenantId, { name: 1 }).lean()
  await runWithTenant(tenantId, async () => {
    await User.updateOne({ _id: user._id }, { lastLoginAt: new Date() })
    await audit(req, { tenantId, action: 'auth.login', targetType: 'user', targetId: String(user._id), actorLabel: user.name, meta: { deviceUid } })
  })
  res.json({
    ok: true,
    accessToken: signAccess({ sub: String(user._id), tid: tenantId, role: user.role as Role }),
    refreshToken,
    user: { id: String(user._id), name: user.name, role: user.role, tenantId, mustChangePassword: user.mustChangePassword },
    tenant: { id: tenantId, name: tenant?.name ?? '' },
  })
}))

const refreshBody = z.object({ refreshToken: z.string().min(20).max(200) })

authRouter.post('/refresh', validateBody(refreshBody), asyncHandler(async (req, res) => {
  const { tenantId, userId, refreshToken } = await rotateSession((req.body as z.infer<typeof refreshBody>).refreshToken)
  const user = await runWithTenant(tenantId, () => User.findById(userId).lean())
  if (!user || user.status !== 'active') throw AppError.unauthorized('Account not active', 'ACCOUNT_INACTIVE')
  res.json({ ok: true, accessToken: signAccess({ sub: userId, tid: tenantId, role: user.role as Role }), refreshToken })
}))

authRouter.post('/logout', validateBody(refreshBody), asyncHandler(async (req, res) => {
  await closeSession((req.body as z.infer<typeof refreshBody>).refreshToken)
  res.json({ ok: true })
}))

authRouter.get('/me', authenticate, asyncHandler(async (req, res) => {
  const u = await User.findById(req.user!.id).lean()
  if (!u) throw AppError.notFound('User')
  res.json({ ok: true, user: { id: String(u._id), name: u.name, role: u.role, email: u.email, phone: u.phone, siteIds: u.siteIds.map(String), mustChangePassword: u.mustChangePassword, tenantId: String(u.tenantId) } })
}))

const pwBody = z.object({ current: z.string().min(1).max(200), next: z.string().min(1).max(200) })

/** Change own password (guards: own PIN, 4–6 digits). Clears the "must change" flag. */
authRouter.post('/password', authenticate, validateBody(pwBody), asyncHandler(async (req, res) => {
  const { current, next } = req.body as z.infer<typeof pwBody>
  const u = await User.findById(req.user!.id).select('+passwordHash +pinHash')
  if (!u) throw AppError.notFound('User')
  const isGuard = u.role === 'guard'
  if (isGuard ? !/^\d{4,6}$/.test(next) : next.length < 8) throw AppError.badRequest(isGuard ? 'PIN must be 4–6 digits' : 'Password must be at least 8 characters', 'WEAK_SECRET')
  if (!(await verifySecret(current, isGuard ? u.pinHash : u.passwordHash))) throw AppError.unauthorized('Current password is wrong', 'LOGIN_FAILED')
  if (isGuard) u.pinHash = await hashSecret(next)
  else u.passwordHash = await hashSecret(next)
  u.mustChangePassword = false
  await u.save()
  await audit(req, { tenantId: req.user!.tenantId, action: 'auth.password_changed', targetType: 'user', targetId: String(u._id) })
  res.json({ ok: true })
}))
