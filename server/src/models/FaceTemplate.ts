import { Schema, model } from 'mongoose'
import { tenantIdField, tenantPlugin } from '../db/tenantPlugin'

/**
 * One reference face per guard. The template is AES-256-GCM encrypted (FACE_KEY) and never selected
 * by default. Thumbnails exist only while waiting for approval, unless the agency keeps photos.
 */
const faceSchema = new Schema(
  {
    tenantId: tenantIdField,
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    state: { type: String, enum: ['pending', 'approved', 'rejected'], required: true },
    enc: { type: { iv: String, tag: String, data: String }, select: false, _id: false },
    version: { type: Number, default: 1 },
    liveness: { type: String, enum: ['blink', 'turn'], required: true },
    captures: { type: Number, required: true },
    thumbs: { type: [String], select: false, default: undefined },
    enrolledBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    enrolledByName: String,
    enrolledAt: { type: Date, default: () => new Date() },
    decidedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    decidedAt: Date,
    rejectReason: { type: String, maxlength: 200 },
  },
  { timestamps: true },
)
faceSchema.plugin(tenantPlugin)
faceSchema.index({ tenantId: 1, userId: 1 }, { unique: true })
faceSchema.index({ tenantId: 1, state: 1 })

export const FaceTemplate = model('FaceTemplate', faceSchema)
