import { Schema, model, type InferSchemaType } from 'mongoose'
import { tenantIdField, tenantPlugin } from '../db/tenantPlugin'

/**
 * A checkpoint scan. result: verified (counts for the round), review (guard saved it although
 * GPS failed, supervisor decides), refused (wrong / old QR — kept as a fraud signal).
 */
const scanSchema = new Schema(
  {
    tenantId: tenantIdField,
    clientId: { type: String, required: true },
    siteId: { type: Schema.Types.ObjectId, ref: 'Site' },
    roundId: { type: Schema.Types.ObjectId, ref: 'Round' },
    checkpointId: { type: Schema.Types.ObjectId, ref: 'Checkpoint' },
    code: String,
    guardId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    guardName: String,
    at: { type: Date, required: true },
    clientAt: Date,
    lat: Number, lng: Number, acc: Number, distanceM: Number, mock: Boolean,
    result: { type: String, enum: ['verified', 'review', 'refused'], required: true },
    reason: String,
    flags: { type: [String], default: [] },
    offline: { type: Boolean, default: false },
    note: String,
    /** Random face check asked at this scan: pending → passed / failed / missed (FACE_CHECK_MISSED). */
    faceCheck: { state: { type: String, enum: ['pending', 'passed', 'failed', 'missed'] }, score: Number, at: Date },
  },
  { timestamps: true },
)
scanSchema.plugin(tenantPlugin)
scanSchema.index({ tenantId: 1, clientId: 1 }, { unique: true })
scanSchema.index({ tenantId: 1, roundId: 1, at: 1 })
scanSchema.index({ tenantId: 1, siteId: 1, at: -1 })

export type ScanShape = InferSchemaType<typeof scanSchema>
export const Scan = model('Scan', scanSchema)
