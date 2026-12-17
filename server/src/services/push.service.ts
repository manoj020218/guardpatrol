import { readFileSync } from 'node:fs'
import jwt from 'jsonwebtoken'
import { env } from '../config/env'
import { logger } from '../config/logger'
import { runUnscoped } from '../db/tenantContext'
import { User } from '../models/User'

/**
 * Firebase Cloud Messaging (HTTP v1) without the Firebase SDK: a service-account JWT is swapped for an
 * access token, then one POST per message. No service-account file → push is off and nothing is sent.
 */
type Account = { project_id: string; client_email: string; private_key: string; token_uri: string }
let account: Account | null | undefined
let access: { token: string; until: number } | null = null

function loadAccount(): Account | null {
  if (account !== undefined) return account
  account = null
  if (!env.FCM_SERVICE_ACCOUNT_FILE) return null
  try {
    const a = JSON.parse(readFileSync(env.FCM_SERVICE_ACCOUNT_FILE, 'utf8')) as Account
    if (a.project_id && a.client_email && a.private_key) account = { ...a, token_uri: a.token_uri || 'https://oauth2.googleapis.com/token' }
  } catch (e) { logger.warn({ err: (e as Error).message }, 'push: service account file not readable, push off') }
  return account
}

export const pushEnabled = (): boolean => !!loadAccount()

async function accessToken(a: Account): Promise<string> {
  if (access && access.until > Date.now() + 60_000) return access.token
  const now = Math.floor(Date.now() / 1000)
  const assertion = jwt.sign({ iss: a.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: a.token_uri, iat: now, exp: now + 3600 }, a.private_key, { algorithm: 'RS256' })
  const r = await fetch(a.token_uri, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }), signal: AbortSignal.timeout(10_000) })
  if (!r.ok) throw new Error(`token ${r.status}`)
  const j = (await r.json()) as { access_token: string; expires_in: number }
  access = { token: j.access_token, until: Date.now() + j.expires_in * 1000 }
  return j.access_token
}

/** Android channel the app creates: high importance, default sound, shows over the lock screen. */
export const DUTY_CHANNEL = 'duty_changes'

/** Sends one notification. Returns false when the phone's token is gone (then it is removed from the user). */
export async function sendPush(token: string, msg: { title?: string; body?: string; data?: Record<string, string>; dataOnly?: boolean }): Promise<boolean> {
  const a = loadAccount()
  if (!a) return false
  try {
    const r = await fetch(`https://fcm.googleapis.com/v1/projects/${a.project_id}/messages:send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await accessToken(a)}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        // dataOnly: the app's own service shows the notification and plays the sound (works with the app closed).
        message: msg.dataOnly
          ? { token, data: msg.data ?? {}, android: { priority: 'HIGH', ttl: '86400s' } }
          : {
              token,
              notification: { title: msg.title, body: msg.body },
              data: msg.data ?? {},
              android: { priority: 'HIGH', ttl: '86400s', notification: { channel_id: DUTY_CHANNEL, sound: 'default', default_vibrate_timings: true, notification_priority: 'PRIORITY_MAX', visibility: 'PUBLIC' } },
            },
      }),
      signal: AbortSignal.timeout(10_000),
    })
    if (r.ok) return true
    const text = await r.text()
    if (r.status === 404 || /UNREGISTERED|registration-token-not-registered/.test(text)) {
      await runUnscoped(() => User.updateMany({ 'push.token': token }, { $unset: { push: 1 } }))
    } else logger.warn({ status: r.status }, 'push: send failed')
    return false
  } catch (e) {
    logger.warn({ err: (e as Error).message }, 'push: send error')
    return false
  }
}
