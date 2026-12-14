import type { Role } from '@jgp/shared'

export type AuthUser = { id: string; tenantId: string; role: Role; name: string; siteIds: string[]; reviewMode?: boolean }

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser
    }
  }
}
