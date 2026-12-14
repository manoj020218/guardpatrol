import { Schema, model } from 'mongoose'
import { tenantIdField, tenantPlugin } from '../db/tenantPlugin'

/** Report emailed on a schedule (kit A9 "Email every Monday"): weekly = last 7 days, monthly = last month. */
const scheduleSchema = new Schema(
  {
    tenantId: tenantIdField,
    reportKey: { type: String, required: true },
    siteId: { type: Schema.Types.ObjectId, ref: 'Site' },
    recipients: { type: [String], default: [] },
    frequency: { type: String, enum: ['weekly', 'monthly'], default: 'weekly' },
    weekday: { type: Number, default: 1, min: 0, max: 6 }, // weekly: 1 = Monday
    hour: { type: Number, default: 8, min: 0, max: 23 },   // site time (IST)
    active: { type: Boolean, default: true },
    lastPeriod: String,
    lastSentAt: Date,
    lastError: String,
    createdByName: String,
  },
  { timestamps: true },
)
scheduleSchema.plugin(tenantPlugin)

export const ReportSchedule = model('ReportSchedule', scheduleSchema)
