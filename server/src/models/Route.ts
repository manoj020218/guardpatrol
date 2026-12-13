import { Schema, model, type InferSchemaType } from 'mongoose'
import { tenantIdField, tenantPlugin } from '../db/tenantPlugin'

const stopSchema = new Schema({ checkpointId: { type: Schema.Types.ObjectId, ref: 'Checkpoint', required: true }, mandatory: { type: Boolean, default: true } }, { _id: false })
const scheduleSchema = new Schema({
  start: { type: String, required: true }, end: { type: String, required: true },
  everyMin: { type: Number, default: null }, times: { type: [String], default: [] },
  graceMin: { type: Number, default: 10 }, minMin: { type: Number, default: 5 }, maxMin: { type: Number, default: 45 },
  days: { type: [Number], default: [] }, randomExtra: { type: Number, default: 0 },
}, { _id: false })

/** Checkpoints to walk (fixed or any order) + when (kit A4). Any guard on duty at the site can do its rounds. */
const routeSchema = new Schema(
  {
    tenantId: tenantIdField,
    siteId: { type: Schema.Types.ObjectId, ref: 'Site', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    ordered: { type: Boolean, default: true },
    stops: { type: [stopSchema], default: [] },
    schedule: { type: scheduleSchema, required: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
)
routeSchema.plugin(tenantPlugin)
routeSchema.index({ tenantId: 1, siteId: 1, name: 1 }, { unique: true })

export type RouteShape = InferSchemaType<typeof routeSchema>
export const Route = model('Route', routeSchema)
