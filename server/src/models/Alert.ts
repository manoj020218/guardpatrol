import { Schema, model, type InferSchemaType } from 'mongoose'
import { tenantIdField, tenantPlugin } from '../db/tenantPlugin'

/** Something a supervisor must see: missed / partial round, wrong or old QR (C6). SOS joins in M5. */
const alertSchema = new Schema(
  {
    tenantId: tenantIdField,
    siteId: { type: Schema.Types.ObjectId, ref: 'Site' },
    kind: { type: String, enum: ['round_missed', 'round_partial', 'wrong_qr', 'scan_review', 'incident', 'sos', 'phone_off', 'wake'], required: true },
    sosId: { type: Schema.Types.ObjectId, ref: 'Sos' },
    attendanceId: { type: Schema.Types.ObjectId, ref: 'Attendance' },
    incidentId: { type: Schema.Types.ObjectId, ref: 'Incident' },
    roundId: { type: Schema.Types.ObjectId, ref: 'Round' },
    scanId: { type: Schema.Types.ObjectId, ref: 'Scan' },
    text: { type: String, required: true },
    at: { type: Date, required: true },
    ackBy: { type: Schema.Types.ObjectId, ref: 'User' },
    ackByName: String,
    ackAt: Date,
  },
  { timestamps: true },
)
alertSchema.plugin(tenantPlugin)
alertSchema.index({ tenantId: 1, ackAt: 1, at: -1 })
alertSchema.index({ roundId: 1, kind: 1 }, { unique: true, partialFilterExpression: { roundId: { $exists: true } } })

export type AlertShape = InferSchemaType<typeof alertSchema>
export const Alert = model('Alert', alertSchema)
