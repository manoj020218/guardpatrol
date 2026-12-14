/**
 * Every status in the product, with its one colour and label. Colour = meaning only:
 * green verified/done · amber late/warning · red missed/SOS/failed · blue in progress ·
 * violet needs supervisor review · grey scheduled/inactive. Used by StatusBadge everywhere.
 */
export type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'review' | 'idle'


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
  INDOOR_GPS_SKIPPED: 'Indoor checkpoint: GPS not used',
  NOT_IN_ROUND: 'Scanned when no round was open',
  FACE_CHECK_MISSED: 'Random face check not done',
  FACE_NO_MATCH: 'Face did not match at check-in / out',
  OUT_OUTSIDE_SITE: 'Checked out away from the site',
  OUTSIDE_SITE: 'Checked in away from the site',
  GPS_MOCK: 'Mock / fake location app detected',
}
