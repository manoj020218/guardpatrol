import { Schema, model, type InferSchemaType } from 'mongoose'
import { tenantIdField, tenantPlugin } from '../db/tenantPlugin'

/**
 * A QR label on a wall (spec C1). The QR holds only `JGP1.<code>.<random>`; the random part is
 * the secret. Replace = new token (old one goes to `oldTokens` so it is recognised and refused).
 * Revoke = label stops working until replaced.
 */
const checkpointSchema = new Schema(
  {
    tenantId: tenantIdField,
    siteId: { type: Schema.Types.ObjectId, ref: 'Site', required: true, index: true },
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 12 },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    lat: { type: Number, required: true, min: -90, max: 90 },
    lng: { type: Number, required: true, min: -180, max: 180 },
    radiusM: { type: Number, default: 25, min: 5, max: 500 },
    critical: { type: Boolean, default: false },
    indoor: { type: Boolean, default: false },
    token: { type: String, required: true },
    version: { type: Number, default: 1 },
    replacedAt: Date,
    revoked: { type: Boolean, default: false },
    oldTokens: { type: [String], default: [] },
    status: { type: String, enum: ['active', 'archived'], default: 'active' },
  },
  { timestamps: true },
)
checkpointSchema.plugin(tenantPlugin)
checkpointSchema.index({ token: 1 }, { unique: true })
checkpointSchema.index({ oldTokens: 1 })
checkpointSchema.index({ tenantId: 1, code: 1 }, { unique: true })

export type CheckpointShape = InferSchemaType<typeof checkpointSchema>
export const Checkpoint = model('Checkpoint', checkpointSchema)
