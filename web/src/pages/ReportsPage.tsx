import { useMemo, useState } from 'react'
import { Download, FileSpreadsheet, FileText, Mail } from 'lucide-react'
import { localDate } from '@jgp/shared'
import { Button, Card, DataTable, EmptyState, Field, PageHead, cx } from '@jgp/ui'
import { download } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/useApi'
import { FormError } from './FormError'
import { Schedules } from './ReportSchedules'
import type { Site } from './types'

type Def = { key: string; title: string; period: 'day' | 'month' | 'range' }
type Cell = string | number | null
type Report = { summary: Array<[string, Cell]>; columns: Array<{ key: string; label: string; align?: 'right' }>; rows: Array<Record<string, Cell>>; note?: string }
type Answer = { title: string; meta: { period: string; generated: string; site: string | null }; report: Report; brand: { agency: string; contactLine: string | null; color: string | null; logo: string | null } }

const today = () => localDate(new Date())
const monthStart = () => `${today().slice(0, 7)}-01`

/** Kit A9: 15 reports, preview on screen, PDF / Excel / CSV, weekly email to clients. */
export function ReportsPage() {
  const { me } = useAuth()
  const defs = useApi<{ reports: Def[] }>('/reports')
  const sites = useApi<{ sites: Site[] }>('/sites')
  const [key, setKey] = useState('site_patrol')
  const def = defs.data?.reports.find((r) => r.key === key) ?? defs.data?.reports[0] ?? null
  const [siteId, setSiteId] = useState('')
  const [from, setFrom] = useState(monthStart())
  const [to, setTo] = useState(today())
  const [month, setMonth] = useState(today().slice(0, 7))
  const [day, setDay] = useState(today())
  const q = useMemo(() => {
    if (!def) return null
    const p = def.period === 'day' ? `from=${day}` : def.period === 'month' ? `from=${month}-01` : `from=${from}&to=${to}`
    return `/reports/${def.key}?${p}${siteId ? `&siteId=${siteId}` : ''}`
  }, [def, day, month, from, to, siteId])
  const rep = useApi<Answer>(q)
  const [err, setErr] = useState<unknown>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [showSchedules, setShowSchedules] = useState(false)

  const get = async (fmt: 'pdf' | 'xlsx' | 'csv') => {
    if (!q || !def) return
    setBusy(fmt); setErr(null)
    try { await download(`${q}&format=${fmt}`, `${def.key}.${fmt}`) } catch (e) { setErr(e) } finally { setBusy(null) }
  }
  const color = rep.data?.brand.color ?? '#16233F'
  const canSchedule = me?.role === 'agency_admin'

  return (
    <>
      <PageHead actions={canSchedule ? <Button icon={Mail} kind="ghost" onClick={() => setShowSchedules((x) => !x)} size="sm">Scheduled emails</Button> : undefined} sub="PDF · Excel · CSV · scheduled email to clients" title="Reports" />
      {showSchedules && canSchedule ? <Schedules defs={defs.data?.reports ?? []} sites={sites.data?.sites ?? []} /> : null}
      <div className="grid gap-4 xl:grid-cols-[300px_1fr]">
        <Card pad={false}>
          {(defs.data?.reports ?? []).map((r) => (
            <button className={cx('flex w-full items-center gap-2.5 border-b border-line px-4 py-2.5 text-left text-sm last:border-0', r.key === def?.key ? 'bg-navy-50 font-bold' : 'hover:bg-slate-50')} key={r.key} onClick={() => setKey(r.key)} type="button"><FileText className="text-slate-400" size={15} /> {r.title}</button>
          ))}
        </Card>
        <div className="min-w-0 space-y-4">
          {def ? (
            <Card title={`${def.title} report`}>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Field label="Site"><select className="input" onChange={(e) => setSiteId(e.target.value)} value={siteId}><option value="">{me?.role === 'client' ? 'All my sites' : 'All sites'}</option>{(sites.data?.sites ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
                {def.period === 'day' ? <Field label="Date"><input className="input" max={today()} onChange={(e) => setDay(e.target.value)} type="date" value={day} /></Field> : null}
                {def.period === 'month' ? <Field label="Month"><input className="input" max={today().slice(0, 7)} onChange={(e) => setMonth(e.target.value)} type="month" value={month} /></Field> : null}
                {def.period === 'range' ? <>
                  <Field label="From"><input className="input" max={to} onChange={(e) => setFrom(e.target.value)} type="date" value={from} /></Field>
                  <Field label="To"><input className="input" min={from} onChange={(e) => setTo(e.target.value)} type="date" value={to} /></Field>
                </> : null}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button disabled={busy !== null} icon={FileText} kind="primary" onClick={() => void get('pdf')} size="sm">PDF</Button>
                <Button disabled={busy !== null} icon={FileSpreadsheet} kind="ghost" onClick={() => void get('xlsx')} size="sm">Excel</Button>
                <Button disabled={busy !== null} icon={Download} kind="ghost" onClick={() => void get('csv')} size="sm">CSV</Button>
              </div>
              <div className="mt-2"><FormError error={err ?? rep.error} /></div>
            </Card>
          ) : null}

          {rep.data ? (
            <div className="card overflow-hidden">
              <div className="flex items-center justify-between gap-4 px-6 py-4 text-white" style={{ background: color }}>
                <div className="flex items-center gap-3">
                  {rep.data.brand.logo ? <img alt="" className="h-10 w-10 rounded bg-white object-contain p-0.5" src={`data:image/png;base64,${rep.data.brand.logo}`} /> : null}
                  <div><div className="text-xs text-white/70">{rep.data.brand.agency}{rep.data.brand.contactLine ? ` · ${rep.data.brand.contactLine}` : ''}</div><div className="text-lg font-extrabold">{rep.data.report.columns.length ? rep.data.title : ''}{rep.data.meta.site ? ` · ${rep.data.meta.site}` : ''}</div></div>
                </div>
                <div className="text-right text-xs text-white/70">{rep.data.meta.period}<br />Generated {rep.data.meta.generated}</div>
              </div>
              <div className="grid gap-4 border-b border-line px-6 py-4 text-center" style={{ gridTemplateColumns: `repeat(${Math.max(1, rep.data.report.summary.length)}, minmax(0, 1fr))` }}>
                {rep.data.report.summary.map(([k, v]) => <div key={k}><div className="text-2xl font-extrabold">{v ?? '—'}</div><div className="text-xs text-slate-500">{k}</div></div>)}
              </div>
              {rep.data.report.rows.length ? (
                <DataTable cols={rep.data.report.columns.map((c) => ({ key: c.key, label: c.label, align: c.align }))} rows={rep.data.report.rows.slice(0, 300).map((r) => Object.fromEntries(rep.data!.report.columns.map((c) => [c.key, r[c.key] ?? ''])))} />
              ) : <div className="p-6"><EmptyState icon={FileText} text="Nothing recorded for this period and site." title="No records" /></div>}
              <div className="border-t border-line px-6 py-2.5 text-[10.5px] text-slate-500">{rep.data.report.rows.length > 300 ? `Showing 300 of ${rep.data.report.rows.length} rows — download for all. ` : ''}{rep.data.report.note ? `${rep.data.report.note} ` : ''}Guard Patrol by Jenix · IOTSoft.in</div>
            </div>
          ) : null}
        </div>
      </div>
    </>
  )
}
