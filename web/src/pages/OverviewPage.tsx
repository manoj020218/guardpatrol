import { useNavigate } from 'react-router-dom'
import { CreditCard, MapPinned, Plus, ShieldCheck, UserCog, Users } from 'lucide-react'
import { Button, Card, EmptyState, KpiTile, PageHead } from '@jgp/ui'
import { SUBSCRIPTION, can } from '@jgp/shared'
import { useAuth } from '../lib/auth'
import type { SubscriptionInfo } from './types'

/** M1 overview: account state and usage. The live operations dashboard (kit A1) replaces this in M6. */
export function OverviewPage({ info }: { info: SubscriptionInfo | null }) {
  const { me } = useAuth()
  const nav = useNavigate()
  if (!me) return null
  if (!can(me.role, 'users.manage')) {
    return (
      <>
        <PageHead sub={`Welcome, ${me.name}`} title="Overview" />
        <Card><EmptyState icon={MapPinned} text="Your agency admin assigns sites to you. Patrols, incidents and reports of those sites will show here." title={me.siteIds.length ? `${me.siteIds.length} site(s) assigned` : 'No sites assigned yet'} /></Card>
      </>
    )
  }
  const s = info?.subscription
  return (
    <>
      <PageHead actions={<><Button icon={Plus} kind="accent" onClick={() => nav('/guards?add=1')} size="sm">Add guard</Button><Button icon={UserCog} kind="ghost" onClick={() => nav('/team?add=1')} size="sm">Add team member</Button></>} sub={`Welcome, ${me.name}`} title="Overview" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiTile icon={Users} label="Active guards" sub={info ? `of ${info.limits.guards} in your plan` : ''} tone="ok" value={info ? info.usage.guards : '–'} />
        <KpiTile icon={UserCog} label="Admins & supervisors" sub={info ? `of ${info.limits.admins}` : ''} value={info ? info.usage.admins : '–'} />
        <KpiTile icon={MapPinned} label="Sites" sub={info ? `of ${info.limits.sites} in your plan` : ''} value={info ? info.usage.sites : '–'} />
        <KpiTile icon={CreditCard} label="Plan" sub={s ? (s.daysLeft !== null ? `${s.daysLeft} days left` : 'no end date') : ''} tone={s ? SUBSCRIPTION[s.state].tone : undefined} value={s ? SUBSCRIPTION[s.state].label : '–'} />
      </div>
      <Card className="mt-4" title="Getting started">
        <ol className="space-y-2 text-sm text-slate-700">
          <li className="flex gap-2"><ShieldCheck className="mt-0.5 shrink-0 text-ok" size={16} /> Add each premises under <b>Sites</b>: pin it on the map, set the check-in area and the local emergency numbers.</li>
          <li className="flex gap-2"><ShieldCheck className="mt-0.5 shrink-0 text-ok" size={16} /> Add guards with their mobile number, a 4–6 digit PIN and their site under <b>Guards</b>. Their first login links their phone.</li>
          <li className="flex gap-2"><ShieldCheck className="mt-0.5 shrink-0 text-ok" size={16} /> Each guard enrols their face in the app; approve it under <b>Guards</b>. Then they can start duty with face + GPS.</li>
          <li className="flex gap-2"><ShieldCheck className="mt-0.5 shrink-0 text-ok" size={16} /> Add supervisors and client logins under <b>Team &amp; clients</b> and give them their sites.</li>
          <li className="flex gap-2"><ShieldCheck className="mt-0.5 shrink-0 text-slate-400" size={16} /> QR checkpoints and patrol rounds are being added in the next release.</li>
        </ol>
      </Card>
    </>
  )
}
