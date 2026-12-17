import 'dotenv/config'
import { z } from 'zod'

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3030),
  /** 127.0.0.1 behind nginx; 0.0.0.0 only for LAN tests with a phone */
  HOST: z.string().default('127.0.0.1'),
  MONGO_URI: z.string().min(1),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  REFRESH_TTL_DAYS: z.coerce.number().int().positive().default(30),
  BRIDGE_SECRET: z.string().min(24, 'BRIDGE_SECRET must be at least 24 characters'),
  FACE_KEY: z.string().refine((s) => Buffer.from(s, 'base64').length === 32, 'FACE_KEY must be 32 random bytes, base64'),
  BILLING_BASE: z.string().url().default('https://iotsoft.in'),
  APP_LOGIN_URL: z.string().url().default('https://guardpatrol.iotsoft.in/app'),
  CORS_ORIGINS: z.string().default(''),
  USAGE_REPORT_HOURS: z.coerce.number().min(0).default(24),
  /** Scheduled report emails: smtp(s)://user:pass@host:port — empty = no emails (schedules show the reason). */
  SMTP_URL: z.string().default(''),
  MAIL_FROM: z.string().default('Jenix Guard Patrol <no-reply@iotsoft.in>'),
  LOG_LEVEL: z.string().default('info'),
  /** Firebase service-account JSON file (push to guard phones). Empty = no push; the app still checks on open. */
  FCM_SERVICE_ACCOUNT_FILE: z.string().default(''),
})

const parsed = schema.safeParse(process.env)
if (!parsed.success) {
  // Names only — never print values (they may be secrets).
  const names = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
  throw new Error(`Invalid environment: ${names}`)
}
export const env = parsed.data
export type Env = typeof env
