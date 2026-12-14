import type { IncidentCategory, Severity } from '@jgp/shared'
import { ApiError, NetworkError, post } from './api'
import { dropBlob, getBlob, putBlob, toBase64 } from './media'
import { enqueue } from './queue'

export type MediaItem = { n: number; kind: 'photo' | 'voice'; mime: string; blob: Blob; durationSec?: number }
export type IncidentBody = { clientId: string; category: IncidentCategory; severity: Severity; note?: string; at: string; gps?: { lat: number; lng: number; acc: number; mock?: boolean }; mediaCount: number }
type Answer = { incident: { id: string; ref: string; complete: boolean } }

const retryable = (e: unknown) => e instanceof NetworkError || (e instanceof ApiError && (e.status >= 500 || e.status === 401))

/** Upload one incident and its files. Idempotent on the server, so a replay never makes a second copy. */
export async function uploadIncident(body: IncidentBody, media: Array<Omit<MediaItem, 'blob'> & { blob: Blob | undefined }>): Promise<string> {
  const r = await post<Answer>('/mobile/incidents', body)
  for (const m of media) {
    if (!m.blob) continue // lost from the phone's store: the server shows it as still uploading
    await post(`/mobile/incidents/${r.incident.id}/media`, { n: m.n, kind: m.kind, mime: m.mime, data: await toBase64(m.blob), ...(m.durationSec != null ? { durationSec: m.durationSec } : {}) })
  }
  return r.incident.ref
}

/**
 * Send now; "sent" only after the server confirmed the report AND every file (spec E6).
 * No internet → files to IndexedDB, report to the queue → "saved on phone".
 */
export async function submitIncident(body: IncidentBody, media: MediaItem[]): Promise<{ sent: true; ref: string } | { sent: false }> {
  try {
    return { sent: true, ref: await uploadIncident(body, media) }
  } catch (e) {
    if (!retryable(e)) throw e
    const refs = []
    for (const m of media) {
      const key = `${body.clientId}:${m.n}`
      await putBlob(key, m.blob)
      refs.push({ n: m.n, kind: m.kind, mime: m.mime, durationSec: m.durationSec, key })
    }
    await enqueue({ kind: 'incident', queuedAt: body.at, body, media: refs })
    return { sent: false }
  }
}

/** Queue replay of a saved incident; files are deleted from the phone only after they arrived. */
export async function replayIncident(body: IncidentBody, media: Array<{ n: number; kind: 'photo' | 'voice'; mime: string; durationSec?: number; key: string }>): Promise<void> {
  const withBlobs = await Promise.all(media.map(async (m) => ({ ...m, blob: await getBlob(m.key).catch(() => undefined) })))
  await uploadIncident(body, withBlobs)
  await Promise.all(media.map((m) => dropBlob(m.key).catch(() => undefined)))
}
