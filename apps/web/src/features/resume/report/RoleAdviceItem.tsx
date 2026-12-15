import { Plus } from 'lucide-react'
import { StatusBadge, type StatusTone } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import {
  OUTSIDE_CATALOGUE,
  type AdviceFit,
  type RoleReadiness,
  type RoleRecommendation,
} from '@/lib/api/resume-types'
import { formatPercent } from '../format'

const FIT: Record<AdviceFit, { label: string; tone: StatusTone }> = {
  strong: { label: 'Strong fit', tone: 'success' },
  possible: { label: 'Possible fit', tone: 'warning' },
  stretch: { label: 'Stretch', tone: 'neutral' },
}

/** One recommendation: the title, its fit, the reasons with the skills they cite, and what to build. */
export function RoleAdviceItem({
  rec,
  skillNames,
  readiness,
  interested,
  saving,
  onAddInterest,
}: {
  rec: RoleRecommendation
  /** Skill id to display name, for the skills a reason cites. */
  skillNames: ReadonlyMap<string, string>
  /** The rule engine's readiness for this role in this analysis, when it was one of the targets. */
  readiness: RoleReadiness | undefined
  interested: boolean
  saving: boolean
  onAddInterest: () => void
}) {
  const inCatalogue = rec.catalogueRoleId !== OUTSIDE_CATALOGUE
  const fit = FIT[rec.fit]
  return (
    <li className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-md font-semibold text-text">{rec.title}</h3>
          <StatusBadge tone={fit.tone} label={fit.label} />
          {!inCatalogue && <StatusBadge tone="info" label="Suggested by AI, not scored" />}
        </div>
        {inCatalogue && (
          <Button
            variant="secondary"
            size="sm"
            disabled={interested || saving}
            onClick={onAddInterest}
            aria-label={
              interested ? `${rec.title} is in your interests` : `Add ${rec.title} to my interests`
            }
          >
            {interested ? (
              'In my interests'
            ) : (
              <>
                <Plus /> Add to my interests
              </>
            )}
          </Button>
        )}
      </div>
      {rec.downgradedFrom && (
        <p className="text-sm text-text-muted">
          Lowered from {FIT[rec.downgradedFrom].label.toLowerCase()} to match the rule engine’s
          readiness for this role.
        </p>
      )}
      {inCatalogue && (
        <p className="text-sm text-text-muted">
          {readiness ? (
            <>
              Readiness from the rule engine{' '}
              <span className="font-medium text-text tabular-nums">
                {formatPercent(readiness.score)}
              </span>
            </>
          ) : (
            'Not one of this analysis’s target roles, so it has no readiness score here.'
          )}
        </p>
      )}
      <ul className="space-y-2">
        {rec.reasons.map((reason) => (
          <li key={reason.text} className="text-base text-text">
            <p>{reason.text}</p>
            <p className="mt-1 flex flex-wrap items-center gap-1.5">
              {reason.skillIds.map((id) => (
                <span
                  key={id}
                  className="rounded-sm bg-primary-subtle px-1.5 py-0.5 text-sm font-medium text-primary-text"
                >
                  {skillNames.get(id) ?? id}
                </span>
              ))}
            </p>
            {reason.quote && (
              <blockquote className="mt-1 border-l-2 border-border pl-2 text-sm text-text-muted">
                “{reason.quote}”
              </blockquote>
            )}
          </li>
        ))}
      </ul>
      {rec.skillsToBuild.length > 0 && (
        <p className="flex flex-wrap items-center gap-1.5 text-sm text-text-muted">
          Skills to build
          {rec.skillsToBuild.map((s) => (
            <span
              key={s.name}
              className="rounded-sm border border-border bg-surface-muted px-1.5 py-0.5 text-text"
            >
              {s.name}
            </span>
          ))}
        </p>
      )}
    </li>
  )
}
