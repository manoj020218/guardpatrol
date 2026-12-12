import { Schema, model } from 'mongoose'
import { tenantIdField, tenantPlugin } from '../db/tenantPlugin'

/** Who did what, per agency. Never deleted by the app. */
const auditSchema = new Schema(
  {
    tenantId: tenantIdField,
    actorId: { type: Schema.Types.ObjectId, ref: 'User' },
    actorRole: String,
    actorLabel: String,
    action: { type: String, required: true },
    targetType: String,
    targetId: String,
    ip: String,
    meta: Schema.Types.Mixed,
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)
auditSchema.plugin(tenantPlugin)
auditSchema.index({ tenantId: 1, createdAt: -1 })

export const AuditLog = model('AuditLog', auditSchema)
