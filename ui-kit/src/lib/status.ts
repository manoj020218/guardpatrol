/**
 * Every status in the product, with its one colour and label. Colour = meaning only:
 * green verified/done · amber late/warning · red missed/SOS/failed · blue in progress ·
 * violet needs supervisor review · grey scheduled/inactive. Used by StatusBadge everywhere.
 */
export type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'review' | 'idle'

export const TONE_CLASS: Record<Tone, { badge: string; dot: string; text: string; soft: string; solid: string }> = {
  ok: { badge: 'bg-ok-soft text-ok', dot: 'bg-ok', text: 'text-ok', soft: 'bg-ok-soft', solid: 'bg-ok text-white' },
  warn: { badge: 'bg-warn-soft text-warn', dot: 'bg-warn', text: 'text-warn', soft: 'bg-warn-soft', solid: 'bg-warn text-white' },
  bad: { badge: 'bg-bad-soft text-bad', dot: 'bg-bad', text: 'text-bad', soft: 'bg-bad-soft', solid: 'bg-bad text-white' },
  info: { badge: 'bg-info-soft text-info', dot: 'bg-info', text: 'text-info', soft: 'bg-info-soft', solid: 'bg-info text-white' },
  review: { badge: 'bg-review-soft text-review', dot: 'bg-review', text: 'text-review', soft: 'bg-review-soft', solid: 'bg-review text-white' },
  idle: { badge: 'bg-idle-soft text-idle', dot: 'bg-idle', text: 'text-idle', soft: 'bg-idle-soft', solid: 'bg-idle text-white' },
}

export type PatrolStatus =
  | 'scheduled' | 'in_progress' | 'completed' | 'partial' | 'late' | 'missed' | 'cancelled' | 'under_verification'

export const PATROL_STATUS: Record<PatrolStatus, { label: string; tone: Tone }> = {
  scheduled: { label: 'Scheduled', tone: 'idle' },
  in_progress: { label: 'In progress', tone: 'info' },
  completed: { label: 'Completed', tone: 'ok' },
  partial: { label: 'Partially completed', tone: 'warn' },
  late: { label: 'Late', tone: 'warn' },
  missed: { label: 'Missed', tone: 'bad' },
  cancelled: { label: 'Cancelled', tone: 'idle' },
  under_verification: { label: 'Under verification', tone: 'review' },
}

export type IncidentStatus = 'open' | 'acknowledged' | 'investigating' | 'resolved' | 'closed'
export const INCIDENT_STATUS: Record<IncidentStatus, { label: string; tone: Tone }> = {
  open: { label: 'Open', tone: 'bad' },
  acknowledged: { label: 'Acknowledged', tone: 'warn' },
  investigating: { label: 'Under investigation', tone: 'info' },
  resolved: { label: 'Resolved', tone: 'ok' },
  closed: { label: 'Closed', tone: 'idle' },
}

export type SosStatus = 'pending' | 'delivered' | 'acknowledged' | 'resolved' | 'escalated'
export const SOS_STATUS: Record<SosStatus, { label: string; tone: Tone }> = {
  pending: { label: 'Sending…', tone: 'warn' },
  delivered: { label: 'Delivered', tone: 'info' },
  acknowledged: { label: 'Acknowledged', tone: 'ok' },
  resolved: { label: 'Resolved', tone: 'idle' },
  escalated: { label: 'Escalated', tone: 'bad' },
}

export type DutyStatus = 'on_duty' | 'off_duty' | 'absent' | 'late' | 'on_leave'
export const DUTY_STATUS: Record<DutyStatus, { label: string; tone: Tone }> = {
  on_duty: { label: 'On duty', tone: 'ok' },
  off_duty: { label: 'Off duty', tone: 'idle' },
  absent: { label: 'Absent', tone: 'bad' },
  late: { label: 'Late', tone: 'warn' },
  on_leave: { label: 'On leave', tone: 'info' },
}

export type SubscriptionState = 'trial' | 'active' | 'grace' | 'expired' | 'suspended'
export const SUBSCRIPTION: Record<SubscriptionState, { label: string; tone: Tone }> = {
  trial: { label: 'Free trial', tone: 'info' },
  active: { label: 'Active', tone: 'ok' },
  grace: { label: 'Grace period', tone: 'warn' },
  expired: { label: 'Expired', tone: 'bad' },
  suspended: { label: 'Suspended', tone: 'idle' },
}

/** Suspicious-activity reason codes (shown to supervisors, never as an accusation). */
export const REASON: Record<string, string> = {
  GPS_OUT_OF_RANGE: 'Scanned outside checkpoint radius',
  GPS_WEAK: 'GPS accuracy too weak to verify',
  MOCK_LOCATION: 'Mock / fake location app detected',
  FAST_SCAN: 'Checkpoints completed unusually fast',
  IMPOSSIBLE_TRAVEL: 'Travel speed between checkpoints not possible',
  WRONG_SITE_QR: 'QR belongs to another site',
  REVOKED_QR: 'Old / revoked QR scanned',
  OUT_OF_SEQUENCE: 'Checkpoint scanned out of fixed order',
  TIME_CHANGED: 'Phone clock differs from server time',
  NEW_DEVICE: 'Guard logged in on a new phone',
  FACE_FAILED: 'Face verification failed',
}
