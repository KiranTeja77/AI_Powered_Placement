import { useAnalyses, useAnalysis } from '../queries'
import type { AnalysisDetail } from '@/lib/api/resume-types'

export interface Progress {
  /** When the earlier analysis was made. */
  since: string
  /** Change in points for each role both analyses scored, by role id. */
  deltas: Record<string, number>
  /** Skills counted now that were not counted then. */
  newSkills: string[]
}

/**
 * Compares this analysis with the most recent earlier one that looked at any of the same roles.
 * The earlier one is found from the history list and read once; nothing here is stored.
 */
export function useProgress(detail: AnalysisDetail): Progress | null {
  const history = useAnalyses(0)
  const wanted = new Set(detail.effective.roles.map((r) => r.roleId))
  const previous = history.data?.items.find(
    (a) =>
      a.id !== detail.id &&
      a.createdAt < detail.createdAt &&
      (a.targetRoles.length === 0 || a.targetRoles.some((t) => wanted.has(t.slug))),
  )
  const earlier = useAnalysis(previous?.id ?? '')
  if (!previous || !earlier.data) return null

  const before = new Map(earlier.data.effective.roles.map((r) => [r.roleId, r.score]))
  const deltas: Record<string, number> = {}
  for (const role of detail.effective.roles) {
    const old = before.get(role.roleId)
    if (old !== undefined) deltas[role.roleId] = Math.round((role.score - old) * 10) / 10
  }
  if (Object.keys(deltas).length === 0) return null

  const had = new Set(earlier.data.effective.skills.map((s) => s.id))
  const newSkills = detail.effective.skills.filter((s) => !had.has(s.id)).map((s) => s.name)
  return { since: earlier.data.createdAt, deltas, newSkills }
}
