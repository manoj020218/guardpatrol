import type { Role, SubscriptionView, PlanLimits } from '@jgp/shared'

export type SubscriptionInfo = {
  subscription: SubscriptionView & { plan: string }
  limits: PlanLimits
  usage: { guards: number; admins: number }
  features: string[]
}

export type UserRow = { id: string; role: Role; name: string; email: string | null; phone: string | null; empId: string | null; siteIds: string[]; status: 'active' | 'disabled'; lastLoginAt: string | null }
