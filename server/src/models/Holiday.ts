import { Schema, model } from 'mongoose'
import { tenantIdField, tenantPlugin } from '../db/tenantPlugin'

/** Agency holiday (grid mark H). */
const holidaySchema = new Schema(
  {
    tenantId: tenantIdField,
    date: { type: String, required: true }, // YYYY-MM-DD
    name: { type: String, required: true, trim: true, maxlength: 60 },
  },
  { timestamps: true },
)
holidaySchema.plugin(tenantPlugin)
holidaySchema.index({ tenantId: 1, date: 1 }, { unique: true })

export const Holiday = model('Holiday', holidaySchema)
