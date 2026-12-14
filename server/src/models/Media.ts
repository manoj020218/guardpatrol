import { Schema, model } from 'mongoose'
import { tenantIdField, tenantPlugin } from '../db/tenantPlugin'

/** Incident photo / voice note bytes (small: photos ≤ 600 kB, voice ≤ 900 kB), kept out of the incident document. */
const mediaSchema = new Schema(
  {
    tenantId: tenantIdField,
    incidentId: { type: Schema.Types.ObjectId, ref: 'Incident', required: true },
    n: { type: Number, required: true },
    kind: { type: String, enum: ['photo', 'voice'], required: true },
    mime: { type: String, required: true },
    data: { type: Buffer, required: true },
  },
  { timestamps: true },
)
mediaSchema.plugin(tenantPlugin)
mediaSchema.index({ incidentId: 1, n: 1 }, { unique: true })

export const Media = model('Media', mediaSchema)
