import type { Role, SubscriptionView, PlanLimits } from '@jgp/shared'

export type SubscriptionInfo = {
  subscription: SubscriptionView & { plan: string }
  limits: PlanLimits
  usage: { guards: number; admins: number; sites: number }
  features: string[]
}

export type UserRow = { id: string; role: Role; name: string; email: string | null; phone: string | null; empId: string | null; siteIds: string[]; status: 'active' | 'disabled'; lastLoginAt: string | null }

export type Emergency = { label: string; number: string; onSos: boolean }
export type Site = { id: string; name: string; clientName: string | null; address: string | null; lat: number; lng: number; radiusM: number; minAccuracyM: number; timezone: string; emergency: Emergency[]; status: 'active' | 'archived' }
export type FaceState = 'none' | 'pending' | 'approved' | 'rejected'
export type GuardRow = UserRow & { face?: { state: FaceState; enrolledAt?: string; enrolledByName?: string | null; liveness?: string }; device?: { model: string | null; boundAt: string } | null }
export type Punch = { at: string; method: 'face' | 'manual'; faceScore: number | null; distanceM: number | null; acc: number | null; offline: boolean; flags: string[]; manualByName: string | null; manualReason: string | null }
export type Duty = { id: string; guardId: string; guardName: string | null; siteId: string; shiftDate: string; status: 'on_duty' | 'completed'; in: Punch | null; out: Punch | null; workedMin: number | null }
export type TenantInfo = { id: string; name: string; city: string | null; defaultEmergency: Emergency[]; settings: { faceThreshold: number; randomFaceRate: number; offlineLoginHours: number; keepFacePhotos?: boolean; backupChannel: 'whatsapp' | 'none' }; branding: { contactLine?: string; reportHeader?: string } }
