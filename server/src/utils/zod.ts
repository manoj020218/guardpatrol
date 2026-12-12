import { z } from 'zod'
import { Types } from 'mongoose'

export const objectId = z.string().refine((s) => Types.ObjectId.isValid(s), 'Invalid id')
export const emergencyList = z.array(z.object({
  label: z.string().trim().min(1).max(60),
  number: z.string().trim().regex(/^\+?[0-9][0-9 -]{1,18}$/, 'Enter a phone number'),
  onSos: z.boolean().default(true),
})).max(8).refine((l) => l.filter((e) => e.onSos).length <= 4, 'At most 4 numbers can be shown on the SOS screen')
