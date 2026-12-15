import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose'
import { DEFAULT_FACE_THRESHOLD, DEFAULT_RULES, GRACE_DAYS, type AttendanceRules } from '@jgp/shared'

/** One security agency. Not tenant-scoped itself (it IS the tenant). */
const emergencySchema = new Schema({ label: { type: String, required: true, trim: true, maxlength: 60 }, number: { type: String, required: true, trim: true, maxlength: 20 }, onSos: { type: Boolean, default: true } }, { _id: false })

const limitsSchema = new Schema(
  { guards: { type: Number, required: true }, sites: { type: Number, required: true }, admins: { type: Number, required: true }, checkpoints: { type: Number, required: true } },
  { _id: false },
)

const tenantSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    city: { type: String, trim: true, maxlength: 80 },
    contact: { name: String, phone: String, email: String },
    billingClientId: { type: String, index: { unique: true, sparse: true } },
    createdVia: { type: String, enum: ['signup', 'bridge', 'admin', 'seed'], default: 'bridge' },
    subscription: {
      status: { type: String, enum: ['trial', 'active', 'suspended', 'expired'], default: 'trial' },
      plan: { type: String, default: 'trial' },
      trialEndsAt: Date,
      periodEndsAt: Date,
      /** When the current paid period began (set when billing moves periodEndsAt) — for the dashboard's time bar. */
      periodStartsAt: Date,
      graceDays: { type: Number, default: GRACE_DAYS },
    },
    limits: { type: limitsSchema, required: true },
    features: { type: [String], default: [] },
    /** logo = PNG / JPEG base64 (≤ 150 kB), shown in the web header and on reports (F4). */
    branding: { logoUrl: String, logo: String, color: String, reportHeader: String, contactLine: String },
    defaultEmergency: { type: [emergencySchema], default: [] },
    settings: {
      faceThreshold: { type: Number, default: DEFAULT_FACE_THRESHOLD, min: 40, max: 95 },
      keepFacePhotos: { type: Boolean, default: false },
      randomFaceRate: { type: Number, default: 0.25 },
      offlineLoginHours: { type: Number, default: 72 },
      sosAdminAfterSec: { type: Number, default: 120 },
      sosClientAfterSec: { type: Number, default: 300 },
      /** E3: tell the client's users too after sosClientAfterSec (off unless the agency turns it on). */
      sosToClient: { type: Boolean, default: false },
      /** Guard phone rings at full volume when no checkpoint is scanned for this long in an open round (0 = off). */
      wakeAfterMin: { type: Number, default: 10, min: 0, max: 60 },
      /** Supervisor alerted when an on-duty guard's phone is silent this long (switched off / no network). */
      phoneOffAfterMin: { type: Number, default: 10, min: 3, max: 60 },
      backupChannel: { type: String, enum: ['whatsapp', 'none'], default: 'whatsapp' },
      attendance: {
        lateAfterMin: { type: Number, default: DEFAULT_RULES.lateAfterMin, min: 0, max: 240 },
        earlyBeforeMin: { type: Number, default: DEFAULT_RULES.earlyBeforeMin, min: 0, max: 240 },
        otAfterMin: { type: Number, default: DEFAULT_RULES.otAfterMin, min: 60, max: 1440 },
        halfDayBelowMin: { type: Number, default: DEFAULT_RULES.halfDayBelowMin, min: 0, max: 720 },
      },
    },
    lastUsageReportAt: Date,
    /** Running number for incident ids (IN-1, IN-2 …) per agency. */
    incidentSeq: { type: Number, default: 0 },
  },
  { timestamps: true },
)

/** Settings with defaults filled in (older documents may lack some). */
export function settingsOf(t: { settings?: Partial<Record<string, unknown>> | null } | null | undefined) {
  const s = (t?.settings ?? {}) as Record<string, any>
  return {
    faceThreshold: (s.faceThreshold as number) ?? DEFAULT_FACE_THRESHOLD,
    randomFaceRate: (s.randomFaceRate as number) ?? 0.25,
    offlineLoginHours: (s.offlineLoginHours as number) ?? 72,
    keepFacePhotos: Boolean(s.keepFacePhotos),
  }
}

/** Attendance rules with defaults filled in. */
export function rulesOf(t: { settings?: Partial<Record<string, unknown>> | null } | null | undefined): AttendanceRules {
  const a = ((t?.settings ?? {}) as Record<string, any>).attendance ?? {}
  return {
    lateAfterMin: a.lateAfterMin ?? DEFAULT_RULES.lateAfterMin,
    earlyBeforeMin: a.earlyBeforeMin ?? DEFAULT_RULES.earlyBeforeMin,
    otAfterMin: a.otAfterMin ?? DEFAULT_RULES.otAfterMin,
    halfDayBelowMin: a.halfDayBelowMin ?? DEFAULT_RULES.halfDayBelowMin,
  }
}

export type TenantShape = InferSchemaType<typeof tenantSchema>
export type TenantDoc = HydratedDocument<TenantShape>
export const Tenant = model('Tenant', tenantSchema)
