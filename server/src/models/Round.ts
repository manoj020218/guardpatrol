import { Schema, model, type InferSchemaType } from 'mongoose'
import { tenantIdField, tenantPlugin } from '../db/tenantPlugin'

const stopSchema = new Schema({
  checkpointId: { type: Schema.Types.ObjectId, required: true }, code: String, name: String,
  mandatory: Boolean, critical: Boolean, lat: Number, lng: Number,
}, { _id: false })

/**
 * One planned walk of a route (made by the round job). Stops are copied when the round is
 * made, so later route edits never rewrite history. shiftDate = the date the window starts.
 */
const roundSchema = new Schema(
  {
    tenantId: tenantIdField,
    siteId: { type: Schema.Types.ObjectId, ref: 'Site', required: true },
    routeId: { type: Schema.Types.ObjectId, ref: 'Route', required: true },
    routeName: String,
    shiftDate: { type: String, required: true },
    dueAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    graceMin: Number,
    minMin: Number,
    maxMin: Number,
    random: { type: Boolean, default: false },
    ordered: Boolean,
    stops: { type: [stopSchema], default: [] },
    status: { type: String, enum: ['scheduled', 'in_progress', 'completed', 'partial', 'late', 'missed', 'cancelled', 'under_verification'], default: 'scheduled' },
    verified: { type: [Schema.Types.ObjectId], default: [] },
    firstScanAt: Date,
    /** Random face check (kit 9): decided at the first scan; cpId null = none in this round. */
    faceCheck: { cpId: { type: Schema.Types.ObjectId, ref: 'Checkpoint' }, decidedAt: Date },
    lastScanAt: Date,
    doneAt: Date,
    guardIds: { type: [Schema.Types.ObjectId], default: [] },
    flags: { type: [String], default: [] },
  },
  { timestamps: true },
)
roundSchema.plugin(tenantPlugin)
roundSchema.index({ routeId: 1, dueAt: 1 }, { unique: true })
roundSchema.index({ tenantId: 1, siteId: 1, dueAt: 1 })
roundSchema.index({ status: 1, endsAt: 1 })

export type RoundShape = InferSchemaType<typeof roundSchema>
export const Round = model('Round', roundSchema)
