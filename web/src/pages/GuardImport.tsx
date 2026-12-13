import { useRef, useState } from 'react'
import { Download, FileSpreadsheet, Printer, Upload } from 'lucide-react'
import { Button, Card, DataTable, StatusBadge } from '@jgp/ui'
import { download, fileBase64, post } from '../lib/api'
import { FormError } from './FormError'

type Row = { row: number; name: string; phone: string; empId: string | null; site: string | null; shift: string | null; pinGiven: boolean; error: string | null }
type Preview = { rows: Row[]; good: number; bad: number; limitLeft: number }
type Done = { created: Array<{ row: number; name: string; phone: string; pin: string | null }>; failed: Array<{ row: number; error: string }>; skipped: number }

/** Kit "Bulk add (Excel)": template → check every row → import the good ones → PINs shown once. */
export function GuardImport({ onClose, onDone }: { onClose: () => void; onDone: () => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<{ name: string; data: string } | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [done, setDone] = useState<Done | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)

  const pick = async (f: File | undefined) => {
    if (!f) return
    setError(null); setPreview(null); setDone(null)
    if (f.size > 4_000_000) { setError(new Error('File is too big (max 4 MB)')); return }
    setBusy(true)
    try {
      const data = await fileBase64(f)
      setFile({ name: f.name, data })
      setPreview(await post<Preview>('/users/import', { fileData: data }))
    } catch (e) { setError(e) } finally { setBusy(false); if (input.current) input.current.value = '' }
  }
  const commit = async () => {
    if (!file) return
    setBusy(true); setError(null)
    try { setDone(await post<Done>('/users/import', { fileData: file.data, commit: true })); setPreview(null); await onDone() } catch (e) { setError(e) } finally { setBusy(false) }
  }
  const made = done?.created.filter((c) => c.pin) ?? []

  return (
    <Card className="mb-3" title="Add guards from Excel">
      {!done ? (
        <>
          <ol className="mb-3 list-decimal space-y-1 pl-5 text-sm text-slate-600">
            <li>Download the template. Its Help sheet lists your site and shift names.</li>
            <li>One guard per row: Name and Mobile are needed. Leave PIN empty and one is made for you.</li>
            <li>Upload it. Every row is checked first; nothing is added until you press Import.</li>
          </ol>
          <div className="flex flex-wrap gap-2">
            <Button icon={Download} kind="ghost" onClick={() => void download('/users/import-template.xlsx', 'guards-import-template.xlsx').catch(setError)} size="sm">Template</Button>
            <Button disabled={busy} icon={Upload} onClick={() => input.current?.click()} size="sm">{busy && !preview ? 'Checking…' : file ? 'Choose another file' : 'Upload Excel'}</Button>
            <input accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} ref={input} type="file" />
            <Button kind="ghost" onClick={onClose} size="sm">Close</Button>
          </div>
        </>
      ) : null}
      <div className="mt-2"><FormError error={error} /></div>

      {preview ? (
        <div className="mt-3">
          <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
            <FileSpreadsheet className="text-ok" size={16} /> <b>{file?.name}</b>
            <StatusBadge size="sm" tone="ok">{preview.good} ready</StatusBadge>
            {preview.bad ? <StatusBadge size="sm" tone="bad">{preview.bad} with problems (skipped)</StatusBadge> : null}
            <span className="text-xs text-slate-500">Plan room: {preview.limitLeft} more guards</span>
          </div>
          <div className="max-h-80 overflow-auto rounded-xl border border-line">
            <DataTable
              cols={[{ key: 'r', label: 'Row', w: '50px' }, { key: 'n', label: 'Name' }, { key: 'p', label: 'Mobile' }, { key: 's', label: 'Site · Shift' }, { key: 'k', label: 'PIN' }, { key: 'e', label: 'Check' }]}
              rows={preview.rows.map((r) => ({
                r: <span className="text-xs text-slate-400">{r.row}</span>,
                n: <span className="text-sm">{r.name}{r.empId ? <span className="text-xs text-slate-400"> · {r.empId}</span> : null}</span>,
                p: <span className="text-xs tabular-nums">{r.phone}</span>,
                s: <span className="text-xs">{[r.site ?? 'No site', r.shift ?? 'Default shift'].join(' · ')}</span>,
                k: <span className="text-xs">{r.pinGiven ? 'From file' : 'Made for you'}</span>,
                e: r.error ? <span className="text-xs font-semibold text-bad">{r.error}</span> : <StatusBadge size="sm" tone="ok">OK</StatusBadge>,
              }))}
            />
          </div>
          <div className="mt-3 flex gap-2">
            <Button disabled={busy || preview.good === 0 || preview.good > preview.limitLeft} onClick={() => void commit()}>{busy ? 'Importing…' : `Import ${preview.good} guard${preview.good === 1 ? '' : 's'}`}</Button>
            {preview.good > preview.limitLeft ? <span className="self-center text-xs text-bad">More than your plan allows — remove rows or upgrade.</span> : null}
          </div>
        </div>
      ) : null}

      {done ? (
        <div className="mt-1">
          <p className="text-sm"><b className="text-ok">{done.created.length} guards added.</b>{done.skipped ? ` ${done.skipped} rows skipped.` : ''}{done.failed.length ? ` ${done.failed.length} could not be saved (rows ${done.failed.map((f) => f.row).join(', ')}).` : ''}</p>
          {made.length ? (
            <>
              <p className="mt-2 text-sm text-warn">These PINs are shown <b>only now</b>. Print or note them and give each guard their own PIN.</p>
              <div className="mt-2 max-h-80 overflow-auto rounded-xl border border-line print:max-h-none">
                <DataTable cols={[{ key: 'n', label: 'Guard' }, { key: 'p', label: 'Mobile (login)' }, { key: 'k', label: 'PIN' }]} rows={made.map((c) => ({ n: c.name, p: <span className="tabular-nums">{c.phone}</span>, k: <b className="font-mono tracking-widest">{c.pin}</b> }))} />
              </div>
            </>
          ) : null}
          <div className="mt-3 flex gap-2">
            {made.length ? <Button icon={Printer} kind="ghost" onClick={() => window.print()} size="sm">Print</Button> : null}
            <Button onClick={onClose} size="sm">Done</Button>
          </div>
        </div>
      ) : null}
    </Card>
  )
}
