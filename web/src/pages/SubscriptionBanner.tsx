import { ShieldAlert, Timer } from 'lucide-react'
import { Banner } from '@jgp/ui'
import type { SubscriptionInfo } from './types'

/** Top-of-page notice. Wording follows the approved kit (Subscription screen). */
export function SubscriptionBanner({ info }: { info: SubscriptionInfo | null }) {
  if (!info) return null
  const { state, daysLeft } = info.subscription
  if (state === 'trial' && daysLeft !== null && daysLeft <= 14) {
    return <Banner icon={Timer} title={`Trial: ${daysLeft} day${daysLeft === 1 ? '' : 's'} left`} tone="info">All features on, up to {info.limits.guards} guards. Choose a plan any time — your data stays.</Banner>
  }
  if (state === 'grace') {
    return <Banner icon={ShieldAlert} title={`Subscription ended — ${daysLeft ?? 0} days of grace left`} tone="warn">Everything still works. Renew before the grace period ends to keep adding guards, sites and rounds.</Banner>
  }
  if (state === 'expired') {
    return <Banner icon={ShieldAlert} title="Subscription expired" tone="bad">Adding guards, sites and new rounds is paused. SOS, check-in, scanning and your reports keep working. Nothing is deleted.</Banner>
  }
  if (state === 'suspended') {
    return <Banner icon={ShieldAlert} title="Account suspended" tone="bad">Please contact IOTSoft support. SOS, check-in, scanning and your reports keep working.</Banner>
  }
  return null
}
