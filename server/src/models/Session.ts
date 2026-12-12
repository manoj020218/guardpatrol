import { Schema, model } from 'mongoose'
import { tenantIdField, tenantPlugin } from '../db/tenantPlugin'

/** One login on one device. The refresh token is stored only as a SHA-256 hash. */
const sessionSchema = new Schema(
  {
    tenantId: tenantIdField,
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    deviceUid: { type: String, trim: true, maxlength: 120 },
    userAgent: { type: String, maxlength: 300 },
    expiresAt: { type: Date, required: true },
    revokedAt: Date,
  },
  { timestamps: true },
)
sessionSchema.plugin(tenantPlugin)
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export const Session = model('Session', sessionSchema)
