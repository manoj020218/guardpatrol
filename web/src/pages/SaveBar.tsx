import { CheckCircle2 } from 'lucide-react'
import { Button } from '@jgp/ui'
import { FormError } from './FormError'

/** Save button that stays at the bottom of the screen on long forms, with the result shown beside it. */
export function SaveBar({ busy, label, error, saved, onSave }: { busy: boolean; label: string; error?: unknown; saved?: boolean; onSave?: () => void }) {
  return (
    <div className="sticky -bottom-5 z-20 -mx-5 -mb-5 mt-4 border-t border-line bg-white/95 px-5 py-3 backdrop-blur dark:bg-navy-900/95">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="min-w-0 flex-1">
          {error ? <FormError error={error} /> : saved ? <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ok"><CheckCircle2 size={16} /> Saved.</span> : null}
        </div>
        <Button disabled={busy} icon={CheckCircle2} kind="accent" onClick={onSave} type={onSave ? 'button' : 'submit'}>{busy ? 'Saving…' : label}</Button>
      </div>
    </div>
  )
}
