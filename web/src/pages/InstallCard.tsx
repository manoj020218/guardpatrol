import { useState } from 'react'
import { Share, Smartphone, X } from 'lucide-react'
import { isIos, isPhone, useInstall } from '../lib/install'

const KEY = 'jgp.installDismissedAt'
const dismissedRecently = () => { try { return Date.now() - Number(localStorage.getItem(KEY) ?? 0) < 7 * 86_400_000 } catch { return false } }

/**
 * "Add to Home screen" card for agency owners, supervisors and clients: the dashboard then opens like an app
 * on Android and iPhone, no Play Store / App Store needed. Hidden once installed or dismissed (7 days).
 */
export function InstallCard({ compact = false }: { compact?: boolean }) {
  const { canPrompt, installed, prompt } = useInstall()
  const [hidden, setHidden] = useState(dismissedRecently)
  const ios = isIos()
  if (installed || hidden || (!canPrompt && !ios && (!isPhone() || compact))) return null
  const close = () => { try { localStorage.setItem(KEY, String(Date.now())) } catch { /* ignore */ } setHidden(true) }
  return (
    <div className="mb-4 flex items-start gap-3 rounded-2xl bg-navy px-4 py-3.5 text-white">
      <img alt="" className="h-11 w-11 shrink-0 rounded-xl" src="/app/icons/icon-192.png" />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-extrabold">Add Guard Patrol to your home screen</div>
        <div className="mt-0.5 text-xs text-white/70">Opens like an app — live patrols, alerts and reports in one tap. No download from a store.</div>
        {canPrompt ? (
          <button className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-amber px-3.5 py-2 text-sm font-extrabold text-navy" onClick={() => void prompt()} type="button"><Smartphone size={15} /> Add to Home screen</button>
        ) : ios ? (
          <div className="mt-2 rounded-lg bg-white/10 px-3 py-2 text-xs leading-relaxed">In Safari tap <b>Share</b> <Share className="inline -mt-0.5" size={13} /> at the bottom, then <b>“Add to Home Screen”</b>.</div>
        ) : (
          <div className="mt-2 rounded-lg bg-white/10 px-3 py-2 text-xs leading-relaxed">Open this page in <b>Chrome</b>, tap the menu <b>⋮</b>, then <b>“Add to Home screen”</b> / <b>“Install app”</b>.</div>
        )}
      </div>
      <button aria-label="Not now" className="text-white/50 hover:text-white" onClick={close} type="button"><X size={18} /></button>
    </div>
  )
}
