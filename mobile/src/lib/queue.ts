import { ApiError, NetworkError, post } from './api'
import { K, load, save } from './store'
import type { IncidentBody } from './incidents'

/**
 * Offline queue (EdgeFolio offlineQueue pattern). Each item has its own clientEventId, so a replay
 * that already reached the server comes back as "duplicate" instead of a second record.
 * Replays in order; stops at the first network failure; drops items the server refuses for good.
 */
type Gps = { lat: number; lng: number; acc: number; mock?: boolean }
export type QueuedPunch =
  | { kind: 'checkin' | 'checkout'; queuedAt: string; body: { clientEventId: string; at: string; siteId?: string; gps: Gps; faceScore: number } }
  /** Checkpoint scan made offline: saveForReview so a GPS problem found later is kept for the supervisor, not lost. */
  | { kind: 'scan'; queuedAt: string; body: { clientId: string; token: string; at: string; gps: Gps; saveForReview: true } }
  /** Incident made offline; photo / voice bytes are in IndexedDB under `key`. */
  | { kind: 'incident'; queuedAt: string; body: IncidentBody; media: Array<{ n: number; kind: 'photo' | 'voice'; mime: string; durationSec?: number; key: string }> }

export const getQueue = async () => (await load<QueuedPunch[]>(K.queue)) ?? []
export async function enqueue(item: QueuedPunch) { await save(K.queue, [...(await getQueue()), item]) }

let running: Promise<{ sent: number; dropped: number }> | null = null
export function flushQueue(): Promise<{ sent: number; dropped: number }> {
  running ??= (async () => {
    let items = await getQueue()
    let sent = 0
    let dropped = 0
    while (items.length) {
      const it = items[0]!
      try {
        if (it.kind === 'incident') await (await import('./incidents')).replayIncident(it.body, it.media)
        else await post(it.kind === 'scan' ? '/mobile/scans' : `/mobile/duty/${it.kind}`, it.body)
        sent++
      } catch (e) {
        if (e instanceof NetworkError || (e instanceof ApiError && (e.status >= 500 || e.status === 401))) break
        dropped++ // 4xx: refused for good (e.g. already on duty) — keep the queue moving
      }
      items = items.slice(1)
      await save(K.queue, items)
    }
    return { sent, dropped }
  })().finally(() => { running = null })
  return running
}
