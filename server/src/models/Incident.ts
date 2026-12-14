import { Schema, model, type InferSchemaType } from 'mongoose'
import { INCIDENT_CATEGORIES, SEVERITIES } from '@jgp/shared'
import { tenantIdField, tenantPlugin } from '../db/tenantPlugin'

const STATUS = ['open', 'acknowledged', 'investigating', 'resolved', 'closed'] as const

const eventSchema = new Schema({
  kind: { type: String, required: true }, // reported | status | assigned | severity | note | action
  status: { type: String, enum: STATUS },
  at: { type: Date, required: true },
  byId: { type: Schema.Types.ObjectId, ref: 'User' },
  byName: String,
  note: String,
}, { _id: false })

const mediaRef = new Schema({ n: Number, kind: { type: String, enum: ['photo', 'voice'] }, mime: String, size: Number, durationSec: Number }, { _id: false })

/** A guard's report (kit 10) and its handling (kit A7). History is append-only (spec E5). */
const incidentSchema = new Schema(
  {
    tenantId: tenantIdField,
    number: { type: Number, required: true },
    clientId: { type: String, required: true },
    siteId: { type: Schema.Types.ObjectId, ref: 'Site', required: true },
    guardId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    guardName: String,
    category: { type: String, enum: INCIDENT_CATEGORIES, required: true },
    severity: { type: String, enum: SEVERITIES, required: true },
    note: { type: String, maxlength: 500 },
    at: { type: Date, required: true },
    receivedAt: { type: Date, required: true },
    offline: { type: Boolean, default: false },
    lat: Number, lng: Number, acc: Number,
    status: { type: String, enum: STATUS, default: 'open' },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User' },
    assignedName: String,
    action: { type: String, maxlength: 1000 },
    /** How many media items the phone said it would send; the guard sees "sent" only when all arrived. */
    mediaExpected: { type: Number, default: 0 },
    media: { type: [mediaRef], default: [] },
    history: { type: [eventSchema], default: [] },
  },
  { timestamps: true },
)
incidentSchema.plugin(tenantPlugin)
incidentSchema.index({ tenantId: 1, clientId: 1 }, { unique: true })
incidentSchema.index({ tenantId: 1, number: 1 }, { unique: true })
incidentSchema.index({ tenantId: 1, siteId: 1, at: -1 })
incidentSchema.index({ tenantId: 1, status: 1, at: -1 })

export type IncidentShape = InferSchemaType<typeof incidentSchema>
export const Incident = model('Incident', incidentSchema)
