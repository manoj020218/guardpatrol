import { useEffect, useState } from 'react'
import { CheckCircle2, ImagePlus, Palette } from 'lucide-react'
import { Button, Card, Field, PageHead, Toggle } from '@jgp/ui'
import { fileBase64, patch } from '../lib/api'
import { logoSrc, useAuth } from '../lib/auth'
import { useApi } from '../lib/useApi'
import { FormError } from './FormError'
import { NextStep } from './SetupGuide'
import { SaveBar } from './SaveBar'
import { EmergencyEditor, cleanEmergency } from './EmergencyEditor'
import type { Emergency, TenantInfo } from './types'

const RATES = [{ v: 0, l: 'Off' }, { v: 0.1, l: '1 in 10 rounds' }, { v: 0.25, l: '1 in 4 rounds' }, { v: 0.5, l: '1 in 2 rounds' }, { v: 1, l: 'Every round' }]

const COLORS = ['#16233F', '#0F766E', '#7F1D1D']

/** Kit A11: branding (logo, name, contact line, report colour), security policy, default emergency numbers. */
export function SettingsPage() {
  const t = useApi<{ tenant: TenantInfo }>('/tenant')
  const { reloadBrand } = useAuth()
  const [logo, setLogo] = useState<string | null | undefined>(undefined) // undefined = unchanged
  const [color, setColor] = useState('#16233F')
  const [f, setF] = useState<{ name: string; contactLine: string; faceThreshold: number; randomFaceRate: number; keepFacePhotos: boolean; backupChannel: 'whatsapp' | 'none'; sosToClient: boolean; sosAdminAfterSec: number; sosClientAfterSec: number; wakeAfterMin: number; phoneOffAfterMin: number } | null>(null)
  const [emergency, setEmergency] = useState<Emergency[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    const x = t.data?.tenant
    if (!x) return
    setF({ name: x.name, contactLine: x.branding.contactLine ?? '', faceThreshold: x.settings.faceThreshold, randomFaceRate: x.settings.randomFaceRate, keepFacePhotos: Boolean(x.settings.keepFacePhotos), backupChannel: x.settings.backupChannel, sosToClient: Boolean(x.settings.sosToClient), sosAdminAfterSec: x.settings.sosAdminAfterSec ?? 120, sosClientAfterSec: x.settings.sosClientAfterSec ?? 300, wakeAfterMin: x.settings.wakeAfterMin ?? 10, phoneOffAfterMin: x.settings.phoneOffAfterMin ?? 10 })
    setEmergency(x.defaultEmergency)
    setColor(x.branding.color ?? '#16233F')
  }, [t.data])
  if (!f) return <div className="p-6 text-sm text-slate-500">{t.error ? <FormError error={t.error} /> : 'Loading…'}</div>

  const save = async () => {
    setBusy(true); setError(null); setSaved(false)
    try {
      await patch('/tenant', {
        name: f.name,
        branding: { contactLine: f.contactLine, color, ...(logo !== undefined ? { logo } : {}) },
        defaultEmergency: cleanEmergency(emergency),
        settings: { faceThreshold: Number(f.faceThreshold), randomFaceRate: f.randomFaceRate, keepFacePhotos: f.keepFacePhotos, backupChannel: f.backupChannel, sosToClient: f.sosToClient, sosAdminAfterSec: f.sosAdminAfterSec, sosClientAfterSec: f.sosClientAfterSec, wakeAfterMin: f.wakeAfterMin, phoneOffAfterMin: f.phoneOffAfterMin },
      })
      setSaved(true)
      setLogo(undefined)
      await Promise.all([t.reload(), reloadBrand()])
    } catch (e) { setError(e) } finally { setBusy(false) }
  }

  return (
    <>
      <PageHead actions={<Button disabled={busy} icon={CheckCircle2} kind="accent" onClick={() => void save()} size="sm">{busy ? 'Saving…' : 'Save'}</Button>} title="Settings" />
      <div className="mb-3 space-y-2"><FormError error={error} />{saved ? <div className="rounded-xl bg-ok-soft px-4 py-2 text-sm font-semibold text-ok">Saved.</div> : null}</div>
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="space-y-4">
          <Card title="Branding">
            <div className="flex items-center gap-4">
              <label className="grid h-16 w-16 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-slate-300 text-xs text-slate-400" title="PNG or JPEG, under 150 kB">
                {(logo === undefined ? logoSrc(t.data?.tenant.branding.logo) : logoSrc(logo)) ? <img alt="Logo" className="h-full w-full object-contain" src={(logo === undefined ? logoSrc(t.data?.tenant.branding.logo) : logoSrc(logo))!} /> : <span className="flex flex-col items-center gap-0.5"><ImagePlus size={16} />Logo</span>}
                <input accept="image/png,image/jpeg" className="hidden" onChange={async (e) => { const file = e.target.files?.[0]; if (!file) return; if (file.size > 150_000) { setError(new Error('Logo must be under 150 kB')); return } setLogo(await fileBase64(file)) }} type="file" />
              </label>
              <div className="flex-1 space-y-2">
                <input aria-label="Agency name" className="input" onChange={(e) => setF({ ...f, name: e.target.value })} value={f.name} />
                <input aria-label="Contact line" className="input" onChange={(e) => setF({ ...f, contactLine: e.target.value })} placeholder="Jaipur · 0141-4000000 · ops@agency.in" value={f.contactLine} />
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2 text-sm"><Palette className="text-slate-400" size={16} /> Report header colour
              {COLORS.map((c) => <button aria-label={c} className={`h-6 w-6 rounded-md ${color === c ? 'ring-2 ring-amber ring-offset-2' : ''}`} key={c} onClick={() => setColor(c)} style={{ background: c }} type="button" />)}
              {logoSrc(t.data?.tenant.branding.logo) && logo !== null ? <button className="ml-auto text-xs font-semibold text-slate-500 underline" onClick={() => setLogo(null)} type="button">Remove logo</button> : null}
            </div>
            <p className="mt-2 text-xs text-slate-500">Logo, name and contact line appear in the dashboard header and on every report. White-label (your name on the app icon and login) is an Enterprise option.</p>
          </Card>
          <EmergencyEditor
            foot="Up to 4 numbers can be ticked for the SOS screen. Used by every site that has no numbers of its own."
            intro="Numbers differ by state and city. These defaults apply to sites without their own list; each site can set its own (Sites)."
            onChange={setEmergency}
            rows={emergency}
            title="Default emergency numbers"
          />
        </div>
        <Card title="Security policy">
          <div className="grid grid-cols-2 gap-3">
            <Field hint="Higher = stricter. 60 % suits most phones" label="Face match threshold (%)"><input className="input" max={95} min={40} onChange={(e) => setF({ ...f, faceThreshold: Number(e.target.value) })} type="number" value={f.faceThreshold} /></Field>
            <Field label="Random face check"><select className="input" onChange={(e) => setF({ ...f, randomFaceRate: Number(e.target.value) })} value={f.randomFaceRate}>{RATES.map((r) => <option key={r.v} value={r.v}>{r.l}</option>)}</select></Field>
            <Field hint="Agency admins' phones start ringing too" label="SOS not acknowledged → agency admin after"><select className="input" onChange={(e) => setF({ ...f, sosAdminAfterSec: Number(e.target.value) })} value={f.sosAdminAfterSec}>{[60, 120, 180, 300].map((v) => <option key={v} value={v}>{v / 60} min</option>)}</select></Field>
            <Field hint="Only if the switch below is on" label="→ client informed after"><select className="input" onChange={(e) => setF({ ...f, sosClientAfterSec: Number(e.target.value) })} value={f.sosClientAfterSec}>{[300, 600, 900].map((v) => <option key={v} value={v}>{v / 60} min</option>)}</select></Field>
            <Field hint="Full volume, even on silent, until a scan or “I'm awake”" label="Wake-up alarm on guard phone"><select className="input" onChange={(e) => setF({ ...f, wakeAfterMin: Number(e.target.value) })} value={f.wakeAfterMin}><option value={0}>Off</option>{[5, 10, 15, 20, 30].map((v) => <option key={v} value={v}>No scan for {v} min in an open round</option>)}</select></Field>
            <Field hint="Switched off or no network — alert + WhatsApp to supervisor" label="Guard phone unreachable alert after"><select className="input" onChange={(e) => setF({ ...f, phoneOffAfterMin: Number(e.target.value) })} value={f.phoneOffAfterMin}>{[5, 10, 15, 30].map((v) => <option key={v} value={v}>{v} min</option>)}</select></Field>
            <Field hint="When an SOS is not acknowledged" label="Backup alert channel"><select className="input" onChange={(e) => setF({ ...f, backupChannel: e.target.value as 'whatsapp' | 'none' })} value={f.backupChannel}><option value="whatsapp">WhatsApp to supervisor + agency admin</option><option value="none">None</option></select></Field>
          </div>
          <div className="mt-3 space-y-2">
            <div className="flex items-center justify-between"><span className="text-sm">Bind each guard to one phone <span className="text-xs text-slate-500">(always on)</span></span><Toggle on /></div>
            <div className="flex items-center justify-between"><span className="text-sm">Tell the client's users (WhatsApp) when an SOS stays unacknowledged</span><Toggle on={f.sosToClient} onChange={(v) => setF({ ...f, sosToClient: v })} /></div>
            <div className="flex items-center justify-between"><span className="text-sm">Keep raw face photos (off = templates only)</span><Toggle on={f.keepFacePhotos} onChange={(v) => setF({ ...f, keepFacePhotos: v })} /></div>
          </div>
        </Card>
      </div>
      <NextStep after="emergency" refresh={saved} />
      <SaveBar busy={busy} error={error} label="Save settings" onSave={() => void save()} saved={saved} />
    </>
  )
}
