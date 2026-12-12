import { createHash, randomBytes, randomInt } from 'node:crypto'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import type { Role } from '@jgp/shared'
import { env } from '../config/env'
import { Session } from '../models/Session'
import { runUnscoped, runWithTenant } from '../db/tenantContext'
import { AppError } from '../utils/AppError'

export type AccessClaims = { sub: string; tid: string; role: Role }

export const hashSecret = (plain: string) => bcrypt.hash(plain, 10)
export const verifySecret = (plain: string, hash: string | undefined | null) => (hash ? bcrypt.compare(plain, hash) : Promise.resolve(false))
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')

/** Readable temporary password, e.g. "k7Q-x2m-91a" (no 0/O/1/l/I). */
export function tempPassword(): string {
  const abc = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const part = () => Array.from({ length: 3 }, () => abc[randomInt(abc.length)]).join('')
  return `${part()}-${part()}-${part()}`
}

export function signAccess(c: AccessClaims): string {
  return jwt.sign(c, env.JWT_SECRET, { expiresIn: env.JWT_ACCESS_TTL as jwt.SignOptions['expiresIn'], algorithm: 'HS256' })
}

export function verifyAccess(token: string): AccessClaims {
  try {
    const p = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] }) as jwt.JwtPayload
    if (typeof p.sub !== 'string' || typeof p.tid !== 'string' || typeof p.role !== 'string') throw new Error('claims')
    return { sub: p.sub, tid: p.tid, role: p.role as Role }
  } catch {
    throw AppError.unauthorized('Session expired, please log in again', 'TOKEN_INVALID')
  }
}

/** New device session; returns the raw refresh token (shown to the client once, stored hashed). */
export async function openSession(tenantId: string, userId: string, deviceUid?: string, userAgent?: string): Promise<string> {
  const raw = randomBytes(32).toString('base64url')
  await runWithTenant(tenantId, () =>
    Session.create({ userId, tokenHash: sha256(raw), deviceUid, userAgent: userAgent?.slice(0, 300), expiresAt: new Date(Date.now() + env.REFRESH_TTL_DAYS * 86_400_000) }),
  )
  return raw
}

/** Rotate: the old refresh token stops working, a new one is issued. Reuse of a revoked token revokes all the user's sessions. */
export async function rotateSession(raw: string): Promise<{ tenantId: string; userId: string; refreshToken: string }> {
  const s = await runUnscoped(() => Session.findOne({ tokenHash: sha256(raw) }))
  if (!s) throw AppError.unauthorized('Please log in again', 'REFRESH_INVALID')
  const tenantId = String(s.tenantId)
  const userId = String(s.userId)
  if (s.revokedAt) {
    await runWithTenant(tenantId, () => Session.updateMany({ userId, revokedAt: null }, { revokedAt: new Date() }))
    throw AppError.unauthorized('Please log in again', 'REFRESH_REUSED')
  }
  if (s.expiresAt < new Date()) throw AppError.unauthorized('Please log in again', 'REFRESH_EXPIRED')
  await runWithTenant(tenantId, () => Session.updateOne({ _id: s._id }, { revokedAt: new Date() }))
  const refreshToken = await openSession(tenantId, userId, s.deviceUid ?? undefined, s.userAgent ?? undefined)
  return { tenantId, userId, refreshToken }
}

export async function closeSession(raw: string): Promise<void> {
  await runUnscoped(() => Session.updateOne({ tokenHash: sha256(raw), revokedAt: null }, { revokedAt: new Date() }))
}
