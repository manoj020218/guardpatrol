import { Schema, model } from 'mongoose'
import { tenantIdField, tenantPlugin } from '../db/tenantPlugin'

/** The one phone a guard may use. First PIN login binds it; an admin "allows a new phone" to release it. */
const deviceSchema = new Schema(
  {
    tenantId: tenantIdField,
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    deviceUid: { type: String, required: true, trim: true, maxlength: 120 },
    model: { type: String, trim: true, maxlength: 120 },
    active: { type: Boolean, default: true },
    boundAt: { type: Date, default: () => new Date() },
    revokedAt: Date,
    revokedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
)
deviceSchema.plugin(tenantPlugin)
deviceSchema.index({ tenantId: 1, userId: 1 }, { unique: true, partialFilterExpression: { active: true } })

export const Device = model('Device', deviceSchema)
