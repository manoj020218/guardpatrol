import { User } from '../models/User'
import { runWithTenant } from '../db/tenantContext'

/** Counted against plan limits and reported to billing. Sites/checkpoints are added with their models (M3). */
export async function countUsage(tenantId: string): Promise<{ guards: number; admins: number }> {
  return runWithTenant(tenantId, async () => {
    const [guards, admins] = await Promise.all([
      User.countDocuments({ role: 'guard', status: 'active' }),
      User.countDocuments({ role: { $in: ['agency_admin', 'supervisor'] }, status: 'active' }),
    ])
    return { guards, admins }
  })
}
