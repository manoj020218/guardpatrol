/** M5 incidents: categories (kit 10), severities and the lifecycle (spec E5). */
import type { IncidentStatus } from './status'
import type { StringKey } from './i18n'

export const INCIDENT_CATEGORIES = ['entry', 'fire', 'theft', 'water', 'electric', 'suspicious', 'damage', 'medical', 'door', 'other'] as const
export type IncidentCategory = (typeof INCIDENT_CATEGORIES)[number]
export const CATEGORY_KEY: Record<IncidentCategory, StringKey> = {
  entry: 'catEntry', fire: 'catFire', theft: 'catTheft', water: 'catWater', electric: 'catElectric',
  suspicious: 'catSuspicious', damage: 'catDamage', medical: 'catMedical', door: 'catDoor', other: 'catOther',
}
export const CATEGORY_LABEL: Record<IncidentCategory, string> = {
  entry: 'Unauthorized entry', fire: 'Fire', theft: 'Theft', water: 'Water leakage', electric: 'Electrical fault',
  suspicious: 'Suspicious activity', damage: 'Equipment damage', medical: 'Medical emergency', door: 'Open door', other: 'Other',
}

export const SEVERITIES = ['low', 'medium', 'high', 'critical'] as const
export type Severity = (typeof SEVERITIES)[number]
export const SEVERITY_TONE: Record<Severity, 'idle' | 'warn' | 'bad'> = { low: 'idle', medium: 'warn', high: 'bad', critical: 'bad' }

export const INCIDENT_FLOW: IncidentStatus[] = ['open', 'acknowledged', 'investigating', 'resolved', 'closed']

/** Forward moves are allowed (skipping is fine); a resolved incident can be reopened; closed is final. */
export function canMove(from: IncidentStatus, to: IncidentStatus): boolean {
  if (from === to || from === 'closed') return false
  if (from === 'resolved' && to === 'investigating') return true
  return INCIDENT_FLOW.indexOf(to) > INCIDENT_FLOW.indexOf(from)
}

/** Limits that keep uploads small on cheap phones and slow networks. */
export const INCIDENT_LIMITS = { photos: 3, photoBytes: 600_000, voiceBytes: 900_000, voiceSec: 60, noteChars: 500 } as const
