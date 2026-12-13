import { Ban, Plus } from 'lucide-react'
import { Button, Card, Toggle } from '@jgp/ui'
import type { Emergency } from './types'

/** Kit "Emergency numbers" card. Numbers differ by state / city in India, so the admin enters them. */
export function EmergencyEditor({ rows, onChange, title = 'Emergency numbers', intro, foot }: { rows: Emergency[]; onChange: (r: Emergency[]) => void; title?: string; intro: string; foot: string }) {
  const set = (i: number, p: Partial<Emergency>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...p } : r)))
  const ticked = rows.filter((r) => r.onSos).length
  return (
    <Card action={<Button icon={Plus} kind="ghost" onClick={() => onChange([...rows, { label: '', number: '', onSos: ticked < 4 }])} size="sm">Add number</Button>} title={title}>
      <p className="mb-3 text-xs text-slate-500">{intro}</p>
      {rows.length ? <div className="mb-1 grid grid-cols-[1fr_120px_70px_28px] gap-2 text-[11px] font-bold text-slate-500"><span>Name</span><span>Number</span><span className="text-center">On SOS</span><span /></div> : null}
      <div className="space-y-2">
        {rows.map((r, i) => (
          <div className="grid grid-cols-[1fr_120px_70px_28px] items-center gap-2" key={i}>
            <input className="input" onChange={(e) => set(i, { label: e.target.value })} placeholder="e.g. Sitapura police station" value={r.label} />
            <input className="input" inputMode="tel" onChange={(e) => set(i, { number: e.target.value })} placeholder="number" value={r.number} />
            <span className="flex justify-center"><Toggle on={r.onSos} onChange={(v) => (v && ticked >= 4 ? undefined : set(i, { onSos: v }))} /></span>
            <button className="text-slate-400 hover:text-bad" onClick={() => onChange(rows.filter((_, j) => j !== i))} title="Remove" type="button"><Ban size={15} /></button>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-slate-500">{foot}</p>
    </Card>
  )
}

/** Drop empty rows before saving. */
export const cleanEmergency = (rows: Emergency[]) => rows.filter((r) => r.label.trim() || r.number.trim()).map((r) => ({ label: r.label.trim(), number: r.number.trim(), onSos: r.onSos }))
