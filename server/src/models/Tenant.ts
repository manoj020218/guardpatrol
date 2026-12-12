import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose'
import { DEFAULT_FACE_THRESHOLD, GRACE_DAYS } from '@jgp/shared'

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
      graceDays: { type: Number, default: GRACE_DAYS },
    },
    limits: { type: limitsSchema, required: true },
    features: { type: [String], default: [] },
    branding: { logoUrl: String, color: String, reportHeader: String, contactLine: String },
    defaultEmergency: { type: [emergencySchema], default: [] },
    settings: {
      faceThreshold: { type: Number, default: DEFAULT_FACE_THRESHOLD, min: 40, max: 95 },
      keepFacePhotos: { type: Boolean, default: false },
      randomFaceRate: { type: Number, default: 0.25 },
      offlineLoginHours: { type: Number, default: 72 },
      sosAdminAfterSec: { type: Number, default: 120 },
      sosClientAfterSec: { type: Number, default: 300 },
      backupChannel: { type: String, enum: ['whatsapp', 'none'], default: 'whatsapp' },
    },
    lastUsageReportAt: Date,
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

export type TenantShape = InferSchemaType<typeof tenantSchema>
export type TenantDoc = HydratedDocument<TenantShape>
export const Tenant = model('Tenant', tenantSchema)
