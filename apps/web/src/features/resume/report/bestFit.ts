import type { BestFitRole, RoleGroup } from '@/lib/api/resume-types'

/** A role the student chose for this analysis, with its readiness and group. */
export interface ChosenRole {
  roleId: string
  name: string
  score: number
  group: RoleGroup | undefined
}

/** Below this readiness a chosen role is described as one the resume shows little of. */
const FEW_SKILLS_BELOW = 35

const GROUP_WORD: Record<RoleGroup, string> = {
  technical: 'technical',
  non_technical: 'non-technical',
}

function percent(score: number): string {
  return `${Math.round(score)}%`
}

/** The weakest of the chosen roles, or null when none were chosen. */
export function weakestChosen(chosen: readonly ChosenRole[]): ChosenRole | null {
  return chosen.reduce<ChosenRole | null>(
    (low, r) => (low === null || r.score < low.score ? r : low),
    null,
  )
}

/**
 * The plain-language lines above the best-fit roles. The first names the best fit; the second only
 * appears when every chosen role is of the other kind and the resume shows more of the best fit,
 * and then says so in terms of the chosen roles' own readiness.
 */
export function bestFitLines(top: BestFitRole, chosen: readonly ChosenRole[]): string[] {
  const lines = [`Your resume fits ${top.name} best (${percent(top.score)}).`]
  const groups = new Set(chosen.map((c) => c.group))
  const strongestChosen = Math.max(0, ...chosen.map((c) => c.score))
  if (
    chosen.length > 0 &&
    !groups.has(undefined) &&
    groups.size === 1 &&
    !groups.has(top.group) &&
    strongestChosen < top.score
  ) {
    const kind = GROUP_WORD[[...groups][0] as RoleGroup]
    lines.push(
      strongestChosen < FEW_SKILLS_BELOW
        ? `Your chosen roles are ${kind}, and your resume shows few of the skills they ask for.`
        : `Your chosen roles are ${kind}, and your resume shows more of the skills ${top.name} asks for.`,
    )
  }
  return lines
}
