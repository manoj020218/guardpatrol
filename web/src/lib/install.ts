import { useEffect, useState } from 'react'

/**
 * "Add to Home screen" (same approach as jenixindia.com): Android Chrome fires beforeinstallprompt once the
 * manifest + service worker are in place — captured here at startup so a button can show the real install
 * popup later. iPhone Safari has no such event: there we show "Share → Add to Home Screen".
 */
type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
let deferred: PromptEvent | null = null
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())

export function setupInstall() {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as PromptEvent; emit() })
  window.addEventListener('appinstalled', () => { deferred = null; emit() })
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => { void navigator.serviceWorker.register('/app/sw.js', { scope: '/app/' }).catch(() => undefined) })
  }
}

export const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches === true || (navigator as { standalone?: boolean }).standalone === true
export const isIos = () => { const ua = navigator.userAgent || ''; return /iphone|ipad|ipod/i.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1) }
export const isPhone = () => /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent || '') || isIos()

export function useInstall() {
  const [, tick] = useState(0)
  useEffect(() => { const f = () => tick((n) => n + 1); subs.add(f); return () => { subs.delete(f) } }, [])
  return {
    canPrompt: Boolean(deferred) && !isStandalone(),
    installed: isStandalone(),
    prompt: async () => {
      if (!deferred) return false
      await deferred.prompt()
      const { outcome } = await deferred.userChoice
      deferred = null
      emit()
      return outcome === 'accepted'
    },
  }
}
