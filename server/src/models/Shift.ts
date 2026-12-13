import { Schema, model } from 'mongoose'
import { tenantIdField, tenantPlugin } from '../db/tenantPlugin'

/** Duty shift of an agency (late / early / OT are measured against it). end < start = overnight. */
const shiftSchema = new Schema(
  {
    tenantId: tenantIdField,
    name: { type: String, required: true, trim: true, maxlength: 60 },
    start: { type: String, required: true },
    end: { type: String, required: true },
    breakMin: { type: Number, default: 0, min: 0, max: 240 },
    weeklyOff: { type: [Number], default: [] },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true },
)
shiftSchema.plugin(tenantPlugin)
shiftSchema.index({ tenantId: 1, name: 1 }, { unique: true })

export const Shift = model('Shift', shiftSchema)
