import { Schema, model } from 'mongoose'
import { tenantIdField, tenantPlugin } from '../db/tenantPlugin'

const punchSchema = new Schema(
  {
    at: { type: Date, required: true },           // real time of the event (server clock; corrected phone time when offline)
    phoneAt: Date,                                // what the phone clock said (D4)
    receivedAt: { type: Date, required: true },   // server time
    clientEventId: { type: String, required: true },
    method: { type: String, enum: ['face', 'manual'], required: true },
    faceScore: Number,
    lat: Number, lng: Number, acc: Number,
    distanceM: Number,
    offline: { type: Boolean, default: false },
    flags: { type: [String], default: [] },       // rule failures on offline replays — for review, never silently dropped
    manualBy: { type: Schema.Types.ObjectId, ref: 'User' },
    manualByName: String,
    manualReason: String,
    note: { type: String, maxlength: 300 },
  },
  { _id: false },
)

/** One duty (check-in → check-out). shiftDate = local date the duty STARTED (night shifts). */
const attendanceSchema = new Schema(
  {
    tenantId: tenantIdField,
    guardId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    guardName: String,
    siteId: { type: Schema.Types.ObjectId, ref: 'Site', required: true },
    shiftDate: { type: String, required: true },
    in: { type: punchSchema, required: true },
    out: { type: punchSchema, default: undefined },
    status: { type: String, enum: ['on_duty', 'completed'], default: 'on_duty' },
    workedMin: Number,
    // Set when an approved correction changed this duty (original times kept for audit).
    correctionId: { type: Schema.Types.ObjectId, ref: 'Correction' },
    correctedFrom: { inAt: Date, outAt: Date },
    /** Guard phone watch while on duty: last contact, switched-off note, alert raised. */
    phone: { seenAt: Date, offAt: Date, alertAt: Date, alertId: { type: Schema.Types.ObjectId, ref: 'Alert' } },
    /** Wake-up alarm on the guard's phone: supervisor request, guard's "I'm awake", last ring raised as an alert. */
    wake: { requestAt: Date, requestByName: String, awakeAt: Date, lastRingId: String },
  },
  { timestamps: true },
)
attendanceSchema.plugin(tenantPlugin)
attendanceSchema.index({ tenantId: 1, 'in.clientEventId': 1 }, { unique: true })
attendanceSchema.index({ tenantId: 1, guardId: 1, status: 1 })
attendanceSchema.index({ tenantId: 1, siteId: 1, shiftDate: 1 })
attendanceSchema.index({ tenantId: 1, guardId: 1, shiftDate: -1 })

export const Attendance = model('Attendance', attendanceSchema)
