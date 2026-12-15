import { env } from '../config/env'
import { logger } from '../config/logger'
import { mailReady, sendMail } from './mail.service'
import { sendWhatsApp } from './sos.service'

export function welcomeText(w: { name: string; org: string; email: string; password: string; trialEndsAt: Date }) {
  const ends = w.trialEndsAt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
  return [
    `Namaste ${w.name},`,
    '',
    `Your Guard Patrol - by Jenix free trial for ${w.org} is ready (until ${ends}).`,
    '',
    `Open your Guard Patrol dashboard: ${env.APP_LOGIN_URL}/login`,
    `Login: ${w.email}`,
    `Temporary password: ${w.password} (you will set your own at first login)`,
    '',
    'Next: add your site, then your guards. Guards install the Android app "Guard Patrol - by Jenix" and log in with their mobile number + PIN.',
    '',
    'Help: WhatsApp +91 72402 26566 · iotsoft.in@gmail.com',
    'IOTSoft · Trust on every round',
  ].join('\n')
}

/** Login details after self-serve signup: email + WhatsApp, best effort (the signup page also shows them). */
export async function sendWelcome(w: { name: string; org: string; email: string; phone?: string | null; password: string; trialEndsAt: Date }) {
  const text = welcomeText(w)
  if (mailReady()) await sendMail({ to: [w.email], subject: 'Your Guard Patrol trial is ready', text }).catch((e) => logger.warn({ e: String(e) }, 'welcome mail failed'))
  if (w.phone) await sendWhatsApp([w.phone], text).catch(() => undefined)
}
