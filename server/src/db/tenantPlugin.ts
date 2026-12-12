import { Schema, Types, type Query, type Aggregate } from 'mongoose'
import { currentTenantId, isUnscoped } from './tenantContext'
import { AppError } from '../utils/AppError'

/**
 * Strict tenant isolation (ARCHITECTURE D2). Adds `tenantId` to the schema and:
 *  - every query gets `tenantId = <current tenant>` added automatically;
 *  - a query with no tenant in context and no tenantId in its filter THROWS (never runs unscoped by accident);
 *  - a filter naming another tenant than the context THROWS;
 *  - new documents take the context tenant and may not name another one.
 * System code that really needs all tenants wraps itself in runUnscoped().
 */
const QUERY_OPS = [
  'countDocuments', 'deleteMany', 'deleteOne', 'distinct', 'find', 'findOne', 'findOneAndDelete',
  'findOneAndReplace', 'findOneAndUpdate', 'replaceOne', 'updateMany', 'updateOne',
] as const

/** Declare this in every tenant-scoped schema so TypeScript knows the field. */
export const tenantIdField = { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true } as const

export class TenantScopeError extends AppError {
  constructor(message: string) {
    super(500, 'TENANT_SCOPE', message)
  }
}

function scopeQuery(q: Query<unknown, unknown>): void {
  if (isUnscoped()) return
  const tid = currentTenantId()
  const filter = q.getFilter() as { tenantId?: unknown }
  if (!tid) {
    if (filter.tenantId === undefined) throw new TenantScopeError(`Unscoped ${q.model.modelName}.${(q as unknown as { op: string }).op} query`)
    return
  }
  if (filter.tenantId !== undefined && String(filter.tenantId) !== tid) {
    throw new TenantScopeError(`Cross-tenant ${q.model.modelName} query`)
  }
  q.where({ tenantId: tid })
}

export function tenantPlugin(schema: Schema): void {
  if (!schema.path('tenantId')) schema.add({ tenantId: tenantIdField })

  for (const op of QUERY_OPS) {
    schema.pre(op as 'find', { document: false, query: true }, function (this: Query<unknown, unknown>) {
      scopeQuery(this)
    })
  }

  schema.pre('aggregate', function (this: Aggregate<unknown>) {
    if (isUnscoped()) return
    const tid = currentTenantId()
    if (!tid) throw new TenantScopeError('Unscoped aggregate')
    this.pipeline().unshift({ $match: { tenantId: new Types.ObjectId(tid) } })
  })

  schema.pre('validate', function (this: { tenantId?: unknown; isNew: boolean }) {
    if (isUnscoped()) return
    const tid = currentTenantId()
    if (!tid) {
      if (this.tenantId == null) throw new TenantScopeError('Document without tenant')
      return
    }
    if (this.tenantId == null) this.tenantId = tid
    else if (String(this.tenantId) !== tid) throw new TenantScopeError('Document for another tenant')
  })

  schema.pre('insertMany', function (next: (err?: Error) => void, docs: Array<{ tenantId?: unknown }>) {
    if (isUnscoped()) return next()
    const tid = currentTenantId()
    for (const d of docs) {
      if (!tid && d.tenantId == null) return next(new TenantScopeError('insertMany without tenant'))
      if (tid && d.tenantId != null && String(d.tenantId) !== tid) return next(new TenantScopeError('insertMany for another tenant'))
      if (tid) d.tenantId = tid
    }
    next()
  })
}
