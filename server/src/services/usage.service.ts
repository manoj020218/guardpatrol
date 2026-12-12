import { User } from '../models/User'
import { Site } from '../models/Site'
import { runWithTenant } from '../db/tenantContext'

/** Counted against plan limits and reported to billing. Checkpoints are added with their model (M3). */
export async function countUsage(tenantId: string): Promise<{ guards: number; admins: number; sites: number }> {
  return runWithTenant(tenantId, async () => {
    const [guards, admins, sites] = await Promise.all([
      User.countDocuments({ role: 'guard', status: 'active' }),
      User.countDocuments({ role: { $in: ['agency_admin', 'supervisor'] }, status: 'active' }),
      Site.countDocuments({ status: 'active' }),
    ])
    return { guards, admins, sites }
  })
}
