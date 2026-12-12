import { CalendarDays, ExternalLink } from 'lucide-react'
import { Card, PageHead, ProgressBar, StatusBadge } from '@jgp/ui'
import { GRACE_DAYS, SUBSCRIPTION } from '@jgp/shared'
import type { SubscriptionInfo } from './types'

const BILLING_URL = (import.meta.env.VITE_BILLING_URL as string | undefined) ?? 'https://iotsoft.in'
const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')

/** Kit screen A10 with live data. Invoices and payment stay in the iotsoft.in billing portal. */
export function SubscriptionPage({ info }: { info: SubscriptionInfo | null }) {
  if (!info) return <PageHead title="Subscription" sub="Loading…" />
  const s = info.subscription
  const rows: Array<[string, number, number]> = [['Active guards', info.usage.guards, info.limits.guards], ['Admins / supervisors', info.usage.admins, info.limits.admins]]
  return (
    <>
      <PageHead sub="Billed by IOTSoft.in · licence follows your plan" title="Subscription" />
      <div className="grid gap-4 xl:grid-cols-[1.1fr_1fr]">
        <Card title="Your plan">
          <div className="flex items-start justify-between">
            <div><div className="text-2xl font-extrabold capitalize">{s.plan === 'trial' ? 'Free trial' : s.plan}</div><div className="text-sm text-slate-500">Limits: {info.limits.guards} guards · {info.limits.sites} sites · {info.limits.checkpoints} checkpoints</div></div>
            <StatusBadge tone={SUBSCRIPTION[s.state].tone}>{SUBSCRIPTION[s.state].label}</StatusBadge>
          </div>
          <div className="mt-4 space-y-3">
            {rows.map(([k, u, m]) => (
              <div key={k}><div className="mb-1 flex justify-between text-sm"><span className="font-semibold">{k}</span><span className="tabular-nums text-slate-500">{u} / {m}</span></div><ProgressBar tone={m && u / m > 0.9 ? 'warn' : 'info'} value={m ? (u / m) * 100 : 0} /></div>
            ))}
          </div>
          <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm">
            <CalendarDays className="mr-1.5 inline text-slate-400" size={15} />
            {s.state === 'trial' ? <>Trial ends <b>{fmt(s.endsAt)}</b></> : s.state === 'grace' ? <>Grace period ends <b>{fmt(s.graceEndsAt)}</b></> : s.endsAt ? <>Renews <b>{fmt(s.endsAt)}</b></> : 'No end date'}
          </div>
        </Card>
        <Card title="Invoices and payment">
          <p className="text-sm text-slate-600">Plans, GST invoices and payments (UPI, bank transfer with UTR, card / net banking) are handled in the IOTSoft billing portal. Your plan here updates automatically after payment.</p>
          <a className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-amber px-4 text-sm font-semibold text-navy" href={BILLING_URL} rel="noreferrer" target="_blank"><ExternalLink size={16} /> Open billing portal</a>
          <p className="mt-3 text-xs text-slate-500">When a subscription ends, adding guards, sites and rounds pauses after a {GRACE_DAYS}-day grace period. SOS, check-in, scanning and reports never stop, and nothing is deleted.</p>
        </Card>
      </div>
    </>
  )
}
