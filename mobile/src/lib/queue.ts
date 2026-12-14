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
  | { kind: 'checkin' | 'checkout'; queuedAt: string; body: { clientEventId: string; at: string; siteId?: string; gps: Gps; faceScore: number; elapsed?: number } }
  /** Checkpoint scan made offline: saveForReview so a GPS problem found later is kept for the supervisor, not lost. */
  | { kind: 'scan'; queuedAt: string; body: { clientId: string; token: string; at: string; gps: Gps; saveForReview: true; elapsed?: number } }
  /** Random face check answered offline (kit 9). */
  | { kind: 'face'; queuedAt: string; body: { clientId: string; score?: number; cancelled?: boolean } }
  /** Incident made offline; photo / voice bytes are in IndexedDB under `key`. */
  | { kind: 'incident'; queuedAt: string; body: IncidentBody; media: Array<{ n: number; kind: 'photo' | 'voice'; mime: string; durationSec?: number; key: string }> }
  /** SOS pressed with no internet: always first in the queue (E2). */
  | { kind: 'sos'; queuedAt: string; body: { clientId: string; at: string; gps?: Gps } }
  | { kind: 'handover'; queuedAt: string; body: { clientId: string; toId: string | null; notes?: string; checklist: string[]; at: string } }

export const getQueue = async () => (await load<QueuedPunch[]>(K.queue)) ?? []
export async function enqueue(item: QueuedPunch) {
  const q = await getQueue()
  await save(K.queue, item.kind === 'sos' ? [item, ...q] : [...q, item])
}
/** Update or remove a queued SOS (location arrived later / it went out directly). */
export async function patchQueuedSos(clientId: string, gps: Gps | null) {
  const q = await getQueue()
  await save(K.queue, gps ? q.map((x) => (x.kind === 'sos' && x.body.clientId === clientId ? { ...x, body: { ...x.body, gps } } : x)) : q.filter((x) => !(x.kind === 'sos' && x.body.clientId === clientId)))
}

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
        else if (it.kind === 'sos') await post('/mobile/sos', it.body)
        else if (it.kind === 'handover') await post('/mobile/handover', it.body)
        else if (it.kind === 'face') { const { clientId, ...rest } = it.body; await post(`/mobile/scans/${clientId}/face`, rest) }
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
