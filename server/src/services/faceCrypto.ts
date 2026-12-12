import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { FACE_DIM } from '@jgp/shared'
import { env } from '../config/env'

/** AES-256-GCM for face templates. Key = FACE_KEY (base64, 32 bytes), never logged. */
const key = () => Buffer.from(env.FACE_KEY, 'base64')

export type Sealed = { iv: string; tag: string; data: string }

export function sealTemplate(embedding: number[]): Sealed {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', key(), iv)
  const buf = Buffer.from(new Float32Array(embedding).buffer)
  const data = Buffer.concat([c.update(buf), c.final()])
  return { iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') }
}

export function openTemplate(s: Sealed): number[] {
  const d = createDecipheriv('aes-256-gcm', key(), Buffer.from(s.iv, 'base64'))
  d.setAuthTag(Buffer.from(s.tag, 'base64'))
  const buf = Buffer.concat([d.update(Buffer.from(s.data, 'base64')), d.final()])
  const out = Array.from(new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4))
  if (out.length !== FACE_DIM) throw new Error('Face template has the wrong size')
  return out
}
