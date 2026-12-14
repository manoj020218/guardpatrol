import { Schema, model } from 'mongoose'
import { FLAG_KINDS } from '@jgp/shared'
import { tenantIdField, tenantPlugin } from '../db/tenantPlugin'

/**
 * Review queue item (kit A8 / S3): one per flagged record. Signals, not verdicts — a supervisor
 * decides each with a note (audited). accept on a scan counts it for its round; accept on a
 * device binds the new phone.
 */
const flagSchema = new Schema(
  {
    tenantId: tenantIdField,
    kind: { type: String, enum: FLAG_KINDS, required: true },
    refId: { type: String, required: true },     // scan / attendance / round id, or "userId:deviceUid"
    siteId: { type: Schema.Types.ObjectId, ref: 'Site' },
    guardId: { type: Schema.Types.ObjectId, ref: 'User' },
    guardName: String,
    codes: { type: [String], default: [] },
    detail: { type: String, maxlength: 400 },
    evidence: { acc: Number, distanceM: Number, mock: Boolean, offline: Boolean, phoneAt: Date, deviceModel: String, deviceUid: String, prevModel: String, faceScore: Number, checkpoint: String, round: String },
    at: { type: Date, required: true },
    status: { type: String, enum: ['open', 'accepted', 'rejected'], default: 'open' },
    decidedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    decidedByName: String,
    decidedAt: Date,
    note: { type: String, maxlength: 500 },
  },
  { timestamps: true },
)
flagSchema.plugin(tenantPlugin)
flagSchema.index({ tenantId: 1, kind: 1, refId: 1 }, { unique: true })
flagSchema.index({ tenantId: 1, status: 1, at: -1 })

export const Flag = model('Flag', flagSchema)
