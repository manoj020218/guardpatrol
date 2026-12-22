import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose'
import { ROLES } from '@jgp/shared'
import { tenantIdField, tenantPlugin } from '../db/tenantPlugin'

/**
 * Everyone who logs in: agency admin, supervisor, client, guard.
 * Email and phone are unique across the whole platform (they are login names).
 */
const userSchema = new Schema(
  {
    tenantId: tenantIdField,
    role: { type: String, enum: ROLES, required: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    passwordHash: { type: String, select: false },
    pinHash: { type: String, select: false },
    siteIds: { type: [Schema.Types.ObjectId], ref: 'Site', default: [] },
    clientId: { type: Schema.Types.ObjectId, ref: 'Client' },
    empId: { type: String, trim: true },
    shiftId: { type: Schema.Types.ObjectId, ref: 'Shift' }, // guards; none = the agency's default shift
    status: { type: String, enum: ['active', 'disabled'], default: 'active' },
    mustChangePassword: { type: Boolean, default: false },
    /** "Forgot password": SHA-256 of the one-time link token and when it stops working. */
    resetTokenHash: { type: String, select: false },
    resetTokenExpires: { type: Date, select: false },
    lastLoginAt: Date,
    /** Firebase push token of the guard's phone (one bound phone per guard). */
    push: { type: new Schema({ token: String, at: Date }, { _id: false }), default: undefined },
    /** Guards: admin changed the site or shift; the phone shows it (with sound) until the guard taps "OK". */
    postingNotice: {
      type: new Schema({ at: Date, fromSiteIds: [Schema.Types.ObjectId], sitesChanged: Boolean, fromShiftId: Schema.Types.ObjectId, shiftChanged: Boolean, seenAt: Date }, { _id: false }),
      default: undefined,
    },
    /** Google Play review account only: no site geofence, face auto-approved, any phone. Set by script, never in the UI. */
    reviewMode: { type: Boolean, default: false },
  },
  { timestamps: true },
)
userSchema.plugin(tenantPlugin)
userSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: 'string' } } })
userSchema.index({ phone: 1 }, { unique: true, partialFilterExpression: { phone: { $type: 'string' } } })
userSchema.index({ tenantId: 1, role: 1, status: 1 })
userSchema.index({ 'push.token': 1 }, { sparse: true })
userSchema.index({ resetTokenHash: 1 }, { sparse: true })

export type UserShape = InferSchemaType<typeof userSchema>
export type UserDoc = HydratedDocument<UserShape>
export const User = model('User', userSchema)
