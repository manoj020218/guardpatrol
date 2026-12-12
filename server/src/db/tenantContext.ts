import { AsyncLocalStorage } from 'node:async_hooks'

/**
 * Which agency (tenant) the current request or job acts for. Set once by `authenticate`;
 * the tenant plugin reads it on every query, so route code cannot forget to scope.
 */
type Ctx = { tenantId?: string; unscoped?: boolean }
const als = new AsyncLocalStorage<Ctx>()

/**
 * Runs fn inside the tenant's context. The result is awaited INSIDE the context: Mongoose
 * queries are lazy and only execute when awaited, so returning the bare query would run it
 * after the context has ended.
 */
export function runWithTenant<T>(tenantId: string, fn: () => T): Promise<Awaited<T>> {
  return als.run({ tenantId }, async () => await fn()) as Promise<Awaited<T>>
}

/** Only for system code that must look across tenants: login lookup, bridge, daily jobs. */
export function runUnscoped<T>(fn: () => T): Promise<Awaited<T>> {
  return als.run({ unscoped: true }, async () => await fn()) as Promise<Awaited<T>>
}

/** For Express: continue the request chain inside the tenant's context. */
export function continueInTenant(tenantId: string, next: () => void): void {
  als.run({ tenantId }, next)
}

export function currentTenantId(): string | undefined {
  return als.getStore()?.tenantId
}

export function isUnscoped(): boolean {
  return als.getStore()?.unscoped === true
}
