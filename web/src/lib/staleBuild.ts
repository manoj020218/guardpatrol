/**
 * After a deploy, a page left open still runs the old build; its lazy files (e.g. the PDF maker)
 * may be gone. Reload once to pick up the new build instead of showing "Something went wrong".
 */
const KEY = 'jgp.reloadedForUpdate'

export function isStaleBuildError(e: unknown): boolean {
  const m = e instanceof Error ? e.message : String(e ?? '')
  return /dynamically imported module|Importing a module script failed|Failed to fetch dynamically|error loading dynamically imported|Unable to preload/i.test(m)
}

/** Reloads at most once per minute (avoids a loop if the file is really missing). */
export function reloadForUpdate(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0)
    if (Date.now() - last < 60_000) return false
    sessionStorage.setItem(KEY, String(Date.now()))
  } catch { /* private mode: still reload */ }
  window.location.reload()
  return true
}

export function setupStaleBuildReload(): void {
  window.addEventListener('vite:preloadError', (event) => {
    if (reloadForUpdate()) event.preventDefault()
  })
}
