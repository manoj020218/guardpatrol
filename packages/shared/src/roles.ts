/** Roles inside one agency (tenant). Jenix super admin lives in the billing platform, not here. */
export const ROLES = ['agency_admin', 'supervisor', 'client', 'guard'] as const
export type Role = (typeof ROLES)[number]

export const PERMISSIONS = [
  'tenant.manage', 'billing.view', 'users.manage', 'sites.manage', 'sites.view', 'guards.manage', 'guards.view',
  'patrols.manage', 'patrols.view', 'attendance.manage', 'attendance.view', 'incidents.manage', 'incidents.view',
  'reviews.decide', 'reports.view', 'audit.view', 'duty.perform', 'sos.respond',
] as const
export type Permission = (typeof PERMISSIONS)[number]

/** Supervisors and clients are additionally limited to their own siteIds by the server. */
export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  agency_admin: PERMISSIONS.filter((p) => p !== 'duty.perform'),
  supervisor: ['sites.view', 'guards.view', 'patrols.view', 'attendance.manage', 'attendance.view', 'incidents.manage', 'incidents.view', 'reviews.decide', 'reports.view', 'sos.respond'],
  client: ['sites.view', 'patrols.view', 'incidents.view', 'reports.view'],
  guard: ['duty.perform'],
}

export function can(role: Role, perm: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(perm)
}
