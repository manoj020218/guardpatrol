import type { Request } from 'express'
import { QUIET_FLAGS, type FlagKind } from '@jgp/shared'
import { Flag } from '../models/Flag'

const id = (x: unknown) => String(x)

type Raise = {
  kind: FlagKind; refId: string; siteId?: unknown; guardId?: unknown; guardName?: string | null
  codes: string[]; detail?: string; evidence?: Record<string, unknown>; at: Date
}

/** Put a flagged record in the review queue (inside the tenant). Same record again → codes merged, stays one item. */
export async function raiseFlag(f: Raise) {
  const codes = [...new Set(f.codes.filter((c) => !QUIET_FLAGS.has(c)))]
  if (!codes.length) return null
  return Flag.findOneAndUpdate(
    { kind: f.kind, refId: f.refId },
    {
      $addToSet: { codes: { $each: codes } },
      $set: { ...(f.detail ? { detail: f.detail.slice(0, 400) } : {}), ...(f.evidence ? { evidence: f.evidence } : {}) },
      $setOnInsert: { siteId: f.siteId, guardId: f.guardId, guardName: f.guardName ?? undefined, at: f.at, status: 'open' },
    },
    { upsert: true, new: true },
  ).lean()
}

export const flagView = (f: Record<string, any>) => ({
  id: id(f._id), kind: f.kind, refId: f.refId, siteId: f.siteId ? id(f.siteId) : null, guardId: f.guardId ? id(f.guardId) : null, guardName: f.guardName ?? null,
  codes: f.codes ?? [], detail: f.detail ?? null, evidence: f.evidence ?? {}, at: f.at, status: f.status,
  decidedByName: f.decidedByName ?? null, decidedAt: f.decidedAt ?? null, note: f.note ?? null,
})

export type DecideFn = (req: Request, f: Record<string, any>, decision: 'accept' | 'reject') => Promise<void>

/** Random face check failed / not done → review queue. */
export async function flagFace(s: Record<string, any>, state: 'failed' | 'missed', score?: number) {
  await raiseFlag({
    kind: 'face', refId: id(s._id), siteId: s.siteId, guardId: s.guardId, guardName: s.guardName, codes: [state === 'failed' ? 'FACE_FAILED' : 'FACE_CHECK_MISSED'], at: s.at,
    detail: state === 'failed' ? `Random face check at ${s.code}: face did not match (${score ?? 0} %)` : `Random face check at ${s.code} was not done`,
    evidence: { checkpoint: s.code, faceScore: score },
  })
}
