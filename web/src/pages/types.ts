import type { AttendanceRules, DayResult, MonthSummary, PlanLimits, Role, ShiftRule, SubscriptionView } from '@jgp/shared'

export type SubscriptionInfo = {
  subscription: SubscriptionView & { plan: string; startsAt: string | null }
  limits: PlanLimits
  usage: { guards: number; admins: number; sites: number }
  features: string[]
}

export type UserRow = { id: string; role: Role; name: string; email: string | null; phone: string | null; empId: string | null; siteIds: string[]; shiftId?: string | null; status: 'active' | 'disabled'; lastLoginAt: string | null; posting?: { at: string; seenAt: string | null } | null }

export type Emergency = { label: string; number: string; onSos: boolean }
export type Site = { id: string; name: string; clientName: string | null; address: string | null; lat: number; lng: number; radiusM: number; minAccuracyM: number; timezone: string; emergency: Emergency[]; status: 'active' | 'archived' }
export type FaceState = 'none' | 'pending' | 'approved' | 'rejected'
export type GuardRow = UserRow & { face?: { state: FaceState; enrolledAt?: string; enrolledByName?: string | null; liveness?: string }; device?: { model: string | null; boundAt: string } | null }
export type Punch = { at: string; method: 'face' | 'manual'; faceScore: number | null; distanceM: number | null; acc: number | null; offline: boolean; flags: string[]; manualByName: string | null; manualReason: string | null }
export type Duty = { id: string; guardId: string; guardName: string | null; siteId: string; shiftDate: string; status: 'on_duty' | 'completed'; in: Punch | null; out: Punch | null; workedMin: number | null; phone?: { seenAt: string; offAt: string | null } | null; wakeRequestAt?: string | null; awakeAt?: string | null }
export type TenantInfo = { id: string; name: string; city: string | null; defaultEmergency: Emergency[]; settings: { faceThreshold: number; randomFaceRate: number; offlineLoginHours: number; keepFacePhotos?: boolean; backupChannel: 'whatsapp' | 'none'; sosToClient?: boolean; sosAdminAfterSec?: number; sosClientAfterSec?: number; wakeAfterMin?: number; phoneOffAfterMin?: number; attendance?: Partial<AttendanceRules> }; branding: { contactLine?: string; reportHeader?: string; color?: string; logo?: string } }

export type ShiftRow = ShiftRule & { id: string; guards?: number }
export type GridRow = { guard: { id: string; name: string; empId: string | null; phone: string | null; siteIds: string[]; status: string }; shift: { id: string; name: string }; days: Array<DayResult | null>; summary: MonthSummary }
export type MonthGrid = { month: string; dates: string[]; today: string; rows: GridRow[] }
export type CorrectionRow = { id: string; guardId: string; guardName: string | null; siteId: string; date: string; kind: 'times' | 'leave'; inTime: string | null; outTime: string | null; reason: string; requestedByName: string | null; requestedRole: string | null; status: 'pending' | 'approved' | 'rejected'; decidedByName: string | null; decidedAt: string | null; decisionNote: string | null; createdAt: string }
export type Holiday = { id: string; date: string; name: string }
export type CheckpointRow = { id: string; siteId: string; code: string; name: string; lat: number; lng: number; radiusM: number; critical: boolean; indoor: boolean; version: number; revoked: boolean; replacedAt: string | null; token?: string }
export type RouteRow = { id: string; siteId: string; name: string; ordered: boolean; active: boolean; stops: Array<{ checkpointId: string; mandatory: boolean }>; schedule: import('@jgp/shared').RouteSchedule }
export type RoundRow = { id: string; routeId: string; routeName: string; siteId: string; shiftDate: string; dueAt: string; endsAt: string; graceMin: number; random: boolean; ordered: boolean; status: import('@jgp/shared').PatrolStatus; open?: boolean; firstScanAt: string | null; doneAt: string | null; flags: string[]; stops: Array<{ checkpointId: string; code: string; name: string; mandatory: boolean; critical: boolean; done: boolean }>; done: number; total: number }
export type ScanRow = { id: string; roundId: string | null; checkpointId: string | null; code: string | null; guardId: string; guardName: string | null; siteId: string | null; at: string; result: 'verified' | 'review' | 'refused'; reason: string | null; distanceM: number | null; acc: number | null; flags: string[]; offline: boolean; note: string | null }
export type AlertRow = { id: string; kind: string; siteId: string | null; roundId: string | null; scanId: string | null; text: string; at: string; ackByName: string | null; ackAt: string | null }
export type IncidentRow = {
  id: string; number: number; ref: string; siteId: string; guardId: string; guardName: string | null; category: import('@jgp/shared').IncidentCategory; title: string
  severity: import('@jgp/shared').Severity; note: string | null; at: string; offline: boolean; lat: number | null; lng: number | null; acc: number | null
  status: import('@jgp/shared').IncidentStatus; assignedTo: string | null; assignedName: string | null; action: string | null
  media: Array<{ n: number; kind: 'photo' | 'voice'; mime: string; size: number; durationSec: number | null }>; mediaExpected: number; complete: boolean
  history?: Array<{ kind: string; status: import('@jgp/shared').IncidentStatus | null; at: string; byName: string | null; note: string | null }>
}
