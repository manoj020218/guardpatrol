/**
 * Face template rules (EdgeFolio cap-face-liveness: MobileFaceNet, 192 numbers, L2-normalised).
 * Matching runs on the phone; the score shown and stored is cosine × 100.
 */
export const FACE_DIM = 192
/** EdgeFolio's proven cosine threshold 0.6 → 60 %. Agencies may raise it in settings. */
export const DEFAULT_FACE_THRESHOLD = 60

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length) throw new Error(`Embedding length mismatch: ${a.length} vs ${b.length}`)
  let dot = 0
  for (let i = 0; i < a.length; i++) dot += (a[i] ?? 0) * (b[i] ?? 0)
  return dot
}

export function normalise(v: readonly number[]): number[] {
  const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1
  return v.map((x) => x / n)
}

/** Enrolment: average the captured angles into one reference template. */
export function averageTemplate(captures: readonly (readonly number[])[]): number[] {
  const sum = new Array<number>(FACE_DIM).fill(0)
  for (const c of captures) for (let i = 0; i < FACE_DIM; i++) sum[i] = (sum[i] ?? 0) + (c[i] ?? 0)
  return normalise(sum)
}

export const faceScorePct = (a: readonly number[], b: readonly number[]) => Math.round(cosineSimilarity(a, b) * 100)
