import { Schema, model } from 'mongoose'
import { tenantIdField, tenantPlugin } from '../db/tenantPlugin'

/** A guard-day marked as leave (from an approved correction). */
const dayLeaveSchema = new Schema(
  {
    tenantId: tenantIdField,
    guardId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: String, required: true },
    correctionId: { type: Schema.Types.ObjectId, ref: 'Correction' },
  },
  { timestamps: true },
)
dayLeaveSchema.plugin(tenantPlugin)
dayLeaveSchema.index({ tenantId: 1, guardId: 1, date: 1 }, { unique: true })

export const DayLeave = model('DayLeave', dayLeaveSchema)
