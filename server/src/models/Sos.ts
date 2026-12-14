import { Schema, model } from 'mongoose'
import { tenantIdField, tenantPlugin } from '../db/tenantPlugin'

/** One SOS. `events` is append-only: what the guard's screen and the audit both read (E1–E3). */
const sosSchema = new Schema(
  {
    tenantId: tenantIdField,
    clientId: { type: String, required: true, maxlength: 64 },
    siteId: { type: Schema.Types.ObjectId, ref: 'Site', required: true },
    guardId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    guardName: String,
    at: { type: Date, required: true },
    receivedAt: { type: Date, required: true },
    offline: { type: Boolean, default: false },
    lat: Number, lng: Number, acc: Number,
    status: { type: String, enum: ['open', 'acknowledged', 'resolved'], default: 'open', index: true },
    level: { type: Number, default: 0 },
    deliveredAt: Date,
    ackAt: Date, ackBy: { type: Schema.Types.ObjectId, ref: 'User' }, ackByName: String,
    resolvedAt: Date, resolvedBy: { type: Schema.Types.ObjectId, ref: 'User' }, resolvedByName: String, resolvedNote: String,
    guardSafeAt: Date,
    events: [{ _id: false, kind: { type: String, required: true }, at: { type: Date, required: true }, byName: String, note: String }],
  },
  { timestamps: true },
)
sosSchema.plugin(tenantPlugin)
sosSchema.index({ tenantId: 1, clientId: 1 }, { unique: true })
sosSchema.index({ tenantId: 1, at: -1 })
export const Sos = model('Sos', sosSchema)

/** Long-lived key for a phone's background service (supervisor SOS alarm or guard duty watch) (the 15-min access token would expire under it). */
const watcherSchema = new Schema(
  {
    tenantId: tenantIdField,
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    tokenHash: { type: String, required: true, unique: true },
    /** sos = supervisor alarm; duty = guard phone on duty (wake-up alarm + phone-off watch). */
    kind: { type: String, enum: ['sos', 'duty'], default: 'sos' },
    deviceUid: String,
    lastSeenAt: Date,
    revokedAt: Date,
  },
  { timestamps: true },
)
watcherSchema.plugin(tenantPlugin)
export const Watcher = model('Watcher', watcherSchema)

/** Duty handover: outgoing guard → next guard (kit 14). */
const handoverSchema = new Schema(
  {
    tenantId: tenantIdField,
    clientId: { type: String, required: true, maxlength: 64 },
    siteId: { type: Schema.Types.ObjectId, ref: 'Site', required: true },
    fromId: { type: Schema.Types.ObjectId, ref: 'User', required: true }, fromName: String,
    toId: { type: Schema.Types.ObjectId, ref: 'User' }, toName: String,
    notes: { type: String, maxlength: 1000 },
    checklist: { type: [String], default: [] },
    stats: { roundsDone: Number, roundsTotal: Number, incidents: Number, minutes: Number },
    at: { type: Date, required: true },
    seenAt: Date,
  },
  { timestamps: true },
)
handoverSchema.plugin(tenantPlugin)
handoverSchema.index({ tenantId: 1, clientId: 1 }, { unique: true })
handoverSchema.index({ tenantId: 1, siteId: 1, at: -1 })
export const Handover = model('Handover', handoverSchema)
