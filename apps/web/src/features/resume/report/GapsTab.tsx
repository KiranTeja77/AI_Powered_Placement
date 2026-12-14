import { Check, CircleHelp, Minus, X } from 'lucide-react'
import { Link } from 'react-router'
import { ReadinessGauge } from '@/components/ReadinessGauge'
import type { GapStatus, Importance, RoleReadiness } from '@/lib/api/resume-types'
import { cn } from '@/lib/utils'
import { BreakdownTable } from '../BreakdownTable'
import { GAP, IMPORTANCE } from '../labels'
import { useRoles } from '../queries'

const ORDER: Importance[] = ['core', 'important', 'bonus']
const ICON = { matched: Check, partial: Minus, possible: CircleHelp, missing: X } as const
const TONE: Record<GapStatus, string> = {
  matched: 'border-success/30 bg-success-subtle text-success-text',
  partial: 'border-warning/30 bg-warning-subtle text-warning-text',
  possible: 'border-warning/30 bg-warning-subtle text-warning-text',
  missing: 'border-danger/30 bg-danger-subtle text-danger-text',
}

/** Where a missing skill is taught: professional skills in the non-technical track, the rest in the technical one. */
function trackFor(category: string | undefined, skillId: string): string {
  const track = category === 'Professional skills' ? 'non-technical' : 'technical'
  return `/s/training/${track}?skill=${encodeURIComponent(skillId)}`
}

/** For each role: matched, partial and missing skills grouped by importance. Missing ones link to training. */
export function GapsTab({ roles }: { roles: RoleReadiness[] }) {
  const catalogue = useRoles()
  const category = new Map<string, string>()
  for (const role of catalogue.data ?? [])
    for (const skill of role.skills) category.set(skill.slug, skill.category)

  return (
    <div className="space-y-6">
      <p className="text-base text-text-muted">
        Readiness is the points you earn divided by the points available. A core skill is worth 3
        points, an important one 2 and a bonus one 1. A skill used in a project or internship counts
        in full and one only listed counts half. Missing skills link to training.
      </p>
      {roles.map((role) => (
        <article key={role.roleId} aria-labelledby={`gap-${role.roleId}`} className="space-y-3">
          <div className="flex items-center gap-3">
            <ReadinessGauge value={role.score} size="sm" label={`${role.name} readiness`} />
            <h3 id={`gap-${role.roleId}`} className="text-md font-semibold text-text">
              {role.name}
            </h3>
          </div>
          {ORDER.map((importance) => {
            const items = role.items.filter((i) => i.importance === importance)
            if (items.length === 0) return null
            return (
              <div key={importance}>
                <h4 className="mb-1.5 text-sm font-medium text-text-muted">
                  {IMPORTANCE[importance]} skills
                </h4>
                <ul className="flex flex-wrap gap-1.5">
                  {items.map((item) => {
                    const status = item.status as GapStatus
                    const Icon = ICON[status]
                    const chip = cn(
                      'inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-sm',
                      TONE[status],
                    )
                    return (
                      <li key={item.skillId}>
                        {status === 'missing' ? (
                          <Link
                            to={trackFor(category.get(item.skillId), item.skillId)}
                            className={cn(chip, 'hover:bg-danger/20')}
                          >
                            <Icon className="size-3.5" aria-hidden="true" />
                            {item.name}
                            <span className="sr-only">
                              , {GAP[status].label.toLowerCase()}. Open training.
                            </span>
                          </Link>
                        ) : (
                          <span className={chip}>
                            <Icon className="size-3.5" aria-hidden="true" />
                            {item.name}
                            <span className="sr-only">, {GAP[status].label.toLowerCase()}</span>
                          </span>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </div>
            )
          })}
          <details className="text-base">
            <summary className="cursor-pointer text-primary">How {role.name} was scored</summary>
            <div className="mt-2">
              <BreakdownTable role={role} />
            </div>
          </details>
        </article>
      ))}
    </div>
  )
}
