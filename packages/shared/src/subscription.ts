import type { SubscriptionState } from './status'

/** Owner decisions (12 Dec 2026): 90-day trial, 15-day grace, trial = 10 guards / 2 sites. */
export const TRIAL_DAYS = 90
export const GRACE_DAYS = 15
export const TRIAL_LIMITS: PlanLimits = { guards: 10, sites: 2, admins: 3, checkpoints: 100 }

export type PlanLimits = { guards: number; sites: number; admins: number; checkpoints: number }

/** What is stored on the tenant. `state` is derived from it with computeSubscription(). */
export type StoredSubscription = {
  status: 'trial' | 'active' | 'suspended' | 'expired'
  trialEndsAt?: Date | string | null
  periodEndsAt?: Date | string | null
  graceDays?: number
}

export type SubscriptionView = {
  state: SubscriptionState
  /** Whole days until the trial/period ends (trial, active) or until grace ends (grace). null = no end. */
  daysLeft: number | null
  endsAt: string | null
  graceEndsAt: string | null
}

const DAY = 86_400_000

export function computeSubscription(sub: StoredSubscription, now: Date = new Date()): SubscriptionView {
  const grace = sub.graceDays ?? GRACE_DAYS
  const endRaw = sub.status === 'trial' ? sub.trialEndsAt : sub.periodEndsAt
  const end = endRaw ? new Date(endRaw) : null
  const graceEnd = end ? new Date(end.getTime() + grace * DAY) : null
  const view = (state: SubscriptionState, until: Date | null): SubscriptionView => ({
    state,
    daysLeft: until ? Math.max(0, Math.ceil((until.getTime() - now.getTime()) / DAY)) : null,
    endsAt: end ? end.toISOString() : null,
    graceEndsAt: graceEnd ? graceEnd.toISOString() : null,
  })
  if (sub.status === 'suspended') return view('suspended', null)
  if (sub.status === 'expired') return view('expired', null)
  if (!end || !graceEnd) return view(sub.status, null)
  if (now <= end) return view(sub.status, end)
  if (now <= graceEnd) return view('grace', graceEnd)
  return view('expired', null)
}

/** Expired / suspended agencies cannot change set-up. SOS, duty, scans, incidents and reading never stop. */
export function isManagementBlocked(state: SubscriptionState): boolean {
  return state === 'expired' || state === 'suspended'
}
