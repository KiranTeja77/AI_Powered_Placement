import type { RoleReadiness } from '@/lib/api/resume-types'

/** A one-line reading of a role's readiness: where the student stands and what to add first. */
export function verdictFor(role: RoleReadiness): string {
  const missingCore = role.items.filter((i) => i.importance === 'core' && i.status === 'missing')
  const stand =
    role.score >= 75
      ? `Ready for ${role.name}`
      : role.score >= 50
        ? `Close to ready for ${role.name}`
        : `Early stage for ${role.name}`
  if (missingCore.length === 0) {
    return role.score >= 75
      ? `${stand}: no core skills missing`
      : `${stand}: core skills are covered`
  }
  return `${stand}: ${missingCore.length} core ${missingCore.length === 1 ? 'skill' : 'skills'} to add`
}
