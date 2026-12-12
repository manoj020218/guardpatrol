import { Schema, model, type InferSchemaType } from 'mongoose'
import { tenantIdField, tenantPlugin } from '../db/tenantPlugin'

const emergencySchema = new Schema({ label: { type: String, required: true, trim: true, maxlength: 60 }, number: { type: String, required: true, trim: true, maxlength: 20 }, onSos: { type: Boolean, default: true } }, { _id: false })

/** A guarded premises. Geofence for duty check-in (M2); checkpoints and routes arrive in M3. */
const siteSchema = new Schema(
  {
    tenantId: tenantIdField,
    name: { type: String, required: true, trim: true, maxlength: 120 },
    clientName: { type: String, trim: true, maxlength: 120 },
    address: { type: String, trim: true, maxlength: 300 },
    lat: { type: Number, required: true, min: -90, max: 90 },
    lng: { type: Number, required: true, min: -180, max: 180 },
    radiusM: { type: Number, default: 150, min: 20, max: 3000 },
    minAccuracyM: { type: Number, default: 50, min: 5, max: 500 },
    timezone: { type: String, default: 'Asia/Kolkata' },
    /** Entered by the admin (no national number is hard-coded). Empty → agency defaults. */
    emergency: { type: [emergencySchema], default: [] },
    status: { type: String, enum: ['active', 'archived'], default: 'active' },
  },
  { timestamps: true },
)
siteSchema.plugin(tenantPlugin)
siteSchema.index({ tenantId: 1, status: 1, name: 1 })

export type SiteShape = InferSchemaType<typeof siteSchema>
export const Site = model('Site', siteSchema)
