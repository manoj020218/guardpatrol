import { CalendarDays, CreditCard, ExternalLink, Receipt } from 'lucide-react'
import { Card, DataTable, EmptyState, PageHead, ProgressBar, StatusBadge } from '@jgp/ui'
import { GRACE_DAYS, SUBSCRIPTION, can, type Tone } from '@jgp/shared'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/useApi'
import type { SubscriptionInfo } from './types'

const SUPPORT_WA = 'https://wa.me/917240226566?text=' + encodeURIComponent('Hi, I want to renew / upgrade my Guard Patrol plan.')
const DAY = 86_400_000
const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
const rupees = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

type Invoice = { number: string; month: string; plan: string | null; cycle: string; amountPaise: number; guards: number; status: string; paidAt: string | null; reference: string | null; createdAt: string; payUrl: string | null }
const INV: Record<string, { label: string; tone: Tone }> = {
  paid: { label: 'Paid', tone: 'ok' }, pending: { label: 'Due', tone: 'warn' }, overdue: { label: 'Overdue', tone: 'bad' },
  proof_submitted: { label: 'Checking payment', tone: 'info' }, waived: { label: 'Waived', tone: 'idle' },
}

/** Kit screen A10 with live data. Invoices come from the IOTSoft billing platform (server-to-server); payment opens its pay page. */
export function SubscriptionPage({ info }: { info: SubscriptionInfo | null }) {
  const { me } = useAuth()
  const admin = Boolean(me && can(me.role, 'tenant.manage'))
  const bill = useApi<{ linked: boolean; unavailable?: boolean; invoices: Invoice[] }>(admin ? '/subscription/billing' : null)
  if (!info) return <PageHead title="Subscription" sub="Loading…" />
  const s = info.subscription
  const rows: Array<[string, number, number]> = [['Active guards', info.usage.guards, info.limits.guards], ['Sites', info.usage.sites, info.limits.sites], ['Admins / supervisors', info.usage.admins, info.limits.admins]]

  // Time bar: how much of the trial / paid period is used.
  const end = s.state === 'grace' ? s.graceEndsAt : s.endsAt
  const start = s.startsAt
  const total = start && end ? Math.max(1, Math.round((+new Date(end) - +new Date(start)) / DAY)) : null
  const used = start && total ? Math.min(total, Math.max(0, Math.round((Date.now() - +new Date(start)) / DAY))) : null
  const left = s.daysLeft
  const timeTone: Tone = s.state === 'grace' || s.state === 'expired' ? 'bad' : left !== null && left <= 7 ? 'warn' : 'info'

  const invoices = bill.data?.invoices ?? []
  const due = invoices.find((i) => i.payUrl)
  return (
    <>
      <PageHead sub="Billed by IOTSoft.in · licence follows your plan" title="Subscription" />
      <div className="grid gap-4 xl:grid-cols-[1.1fr_1fr]">
        <Card title="Your plan">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><div className="text-2xl font-extrabold capitalize">{s.plan === 'trial' ? 'Free trial' : s.plan}</div><div className="text-sm text-slate-500">Limits: {info.limits.guards} guards · {info.limits.sites} sites · {info.limits.checkpoints} checkpoints</div></div>
            <StatusBadge tone={SUBSCRIPTION[s.state].tone}>{SUBSCRIPTION[s.state].label}</StatusBadge>
          </div>
          <div className="mt-4 space-y-3">
            {end ? (
              <div>
                <div className="mb-1 flex justify-between gap-2 text-sm">
                  <span className="font-semibold">{s.state === 'trial' ? 'Trial time' : s.state === 'grace' ? 'Grace period' : 'Plan time'}</span>
                  <span className="tabular-nums text-slate-500">{left !== null ? `${left} day${left === 1 ? '' : 's'} left` : ''}{total && used !== null ? ` · ${used} of ${total} used` : ''}</span>
                </div>
                <ProgressBar tone={timeTone} value={total && used !== null ? (used / total) * 100 : 0} />
              </div>
            ) : null}
            {rows.map(([k, u, m]) => (
              <div key={k}><div className="mb-1 flex justify-between text-sm"><span className="font-semibold">{k}</span><span className="tabular-nums text-slate-500">{u} / {m}</span></div><ProgressBar tone={m && u / m > 0.9 ? 'warn' : 'info'} value={m ? (u / m) * 100 : 0} /></div>
            ))}
          </div>
          <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm">
            <CalendarDays className="mr-1.5 inline text-slate-400" size={15} />
            {s.state === 'trial' ? <>Trial ends <b>{fmt(s.endsAt)}</b></> : s.state === 'grace' ? <>Grace period ends <b>{fmt(s.graceEndsAt)}</b></> : s.endsAt ? <>Renews <b>{fmt(s.endsAt)}</b></> : 'No end date'}
          </div>
        </Card>
        <Card title="Pay or renew">
          {due ? (
            <>
              <p className="text-sm text-slate-600">Invoice <b>{due.number}</b> for <b>{rupees(due.amountPaise)}</b> is due. Pay by UPI, card / net banking, or bank transfer with the UTR number.</p>
              <a className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-amber px-4 text-sm font-semibold text-navy" href={due.payUrl!} rel="noreferrer" target="_blank"><CreditCard size={16} /> Pay {rupees(due.amountPaise)}</a>
            </>
          ) : (
            <>
              <p className="text-sm text-slate-600">{s.state === 'trial' ? 'To move to a paid plan, or to add more guards or sites,' : 'To renew early, upgrade, or add more guards or sites,'} message us on WhatsApp. We send the GST invoice and a payment link; it then shows here, and your plan updates automatically after payment.</p>
              <a className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-amber px-4 text-sm font-semibold text-navy" href={SUPPORT_WA} rel="noreferrer" target="_blank"><ExternalLink size={16} /> Renew / upgrade on WhatsApp</a>
            </>
          )}
          <p className="mt-3 text-xs text-slate-500">When a subscription ends, adding guards, sites and rounds pauses after a {GRACE_DAYS}-day grace period. SOS, check-in, scanning and reports never stop, and nothing is deleted.</p>
        </Card>
      </div>
      {admin ? (
        <div className="mt-4">
          <Card pad={false} title="Payment history">
            {bill.data?.unavailable ? <p className="px-4 pb-4 text-sm text-slate-500">Billing is not reachable right now. Try again in a few minutes.</p>
              : invoices.length === 0 ? <EmptyState icon={Receipt} text={bill.loading ? 'Loading…' : 'Your invoices and payments will show here.'} title={bill.loading ? ' ' : 'No invoices yet'} />
              : <DataTable
                  cols={[{ key: 'no', label: 'Invoice' }, { key: 'month', label: 'Month' }, { key: 'plan', label: 'Plan' }, { key: 'amt', label: 'Amount', align: 'right' }, { key: 'st', label: 'Status' }, { key: 'paid', label: 'Paid on' }, { key: 'act', label: '' }]}
                  rows={invoices.map((i) => ({
                    no: <b>{i.number}</b>,
                    month: i.month,
                    plan: <span className="capitalize">{i.plan ?? '—'}{i.cycle === 'annual' ? ' · yearly' : ''}</span>,
                    amt: <span className="tabular-nums">{rupees(i.amountPaise)}</span>,
                    st: <StatusBadge tone={(INV[i.status] ?? INV.pending!).tone}>{(INV[i.status] ?? INV.pending!).label}</StatusBadge>,
                    paid: i.paidAt ? <span>{fmt(i.paidAt)}{i.reference ? <span className="block text-xs text-slate-500">Ref {i.reference}</span> : null}</span> : '—',
                    act: i.payUrl ? <a className="font-semibold text-navy underline" href={i.payUrl} rel="noreferrer" target="_blank">Pay</a> : null,
                  }))}
                />}
          </Card>
        </div>
      ) : null}
    </>
  )
}
