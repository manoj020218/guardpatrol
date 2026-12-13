import { Schema, model } from 'mongoose'
import { tenantIdField, tenantPlugin } from '../db/tenantPlugin'

/**
 * Attendance correction request (kit A6). Raised by a guard (app) or supervisor / admin (web),
 * decided by an agency admin or a supervisor of that site (not their own request).
 *  - times: set check-in / check-out of one shift date (local HH:MM; out earlier than in = next day)
 *  - leave: mark the day as leave
 */
const correctionSchema = new Schema(
  {
    tenantId: tenantIdField,
    guardId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    guardName: String,
    siteId: { type: Schema.Types.ObjectId, ref: 'Site', required: true },
    date: { type: String, required: true },
    kind: { type: String, enum: ['times', 'leave'], required: true },
    inTime: String,
    outTime: String,
    reason: { type: String, required: true, maxlength: 300 },
    requestedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    requestedByName: String,
    requestedRole: String,
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    decidedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    decidedByName: String,
    decidedAt: Date,
    decisionNote: { type: String, maxlength: 300 },
  },
  { timestamps: true },
)
correctionSchema.plugin(tenantPlugin)
correctionSchema.index({ tenantId: 1, status: 1, createdAt: -1 })
correctionSchema.index({ tenantId: 1, guardId: 1, date: 1 })

export const Correction = model('Correction', correctionSchema)
