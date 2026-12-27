import type { RoleDefinition, RoleGroup } from '@/lib/api/resume-types'

export const ROLE_GROUP_LABEL: Record<RoleGroup, string> = {
  technical: 'Technical',
  non_technical: 'Non-technical',
}

export interface RoleGroupList {
  group: RoleGroup
  label: string
  roles: RoleDefinition[]
}

/**
 * Splits roles into Technical and Non-technical, in that order, keeping each list in the order it
 * came in. A group with no roles is left out, and a role with no group counts as technical.
 */
export function groupRoles(roles: readonly RoleDefinition[]): RoleGroupList[] {
  return (['technical', 'non_technical'] as const)
    .map((group) => ({
      group,
      label: ROLE_GROUP_LABEL[group],
      roles: roles.filter((r) => (r.group ?? 'technical') === group),
    }))
    .filter((g) => g.roles.length > 0)
}
