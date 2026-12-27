import { Plus, Target } from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState } from '@/components/EmptyState'
import { ReadinessGauge } from '@/components/ReadinessGauge'
import { Section } from '@/components/Section'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { AnalysisDetail, BestFitRole } from '@/lib/api/resume-types'
import { useCareerInterests, useRoles, useSaveCareerInterests } from '../queries'
import { ROLE_GROUP_LABEL } from '../roleGroups'
import { bestFitLines, weakestChosen, type ChosenRole } from './bestFit'

function BestFitCard({
  role,
  interested,
  saving,
  onAdd,
}: {
  role: BestFitRole
  interested: boolean
  saving: boolean
  onAdd: () => void
}) {
  return (
    <li className="flex flex-col gap-3 rounded-md border border-border p-4">
      <div className="flex items-start gap-3">
        <ReadinessGauge value={role.score} size="md" label={`${role.name}, best-fit readiness`} />
        <div className="min-w-0">
          <h3 className="text-md font-semibold text-text">{role.name}</h3>
          <Badge variant="outline" className="mt-1">
            {ROLE_GROUP_LABEL[role.group]}
          </Badge>
        </div>
      </div>
      <p className="text-sm text-text-muted">
        Core skills shown:{' '}
        <span className="font-medium text-text tabular-nums">
          {role.matchedCore.length} of {role.coreTotal}
        </span>
      </p>
      {role.matchedCore.length > 0 && (
        <ul aria-label={`Core skills matched for ${role.name}`} className="flex flex-wrap gap-1.5">
          {role.matchedCore.map((s) => (
            <li key={s.skillId}>
              <Badge variant="primary">{s.name}</Badge>
            </li>
          ))}
        </ul>
      )}
      {role.mainMissing && (
        <p className="text-sm text-text-muted">
          Main gap: <span className="font-medium text-text">{role.mainMissing.name}</span>
        </p>
      )}
      {role.categoryMatch && (
        <p className="text-sm text-text-muted">
          The trained classifier also reads this resume as {role.categoryMatch}. It supports the
          ranking and changes no score.
        </p>
      )}
      <Button
        variant="secondary"
        size="sm"
        className="mt-auto self-start"
        disabled={interested || saving}
        onClick={onAdd}
        aria-label={
          interested ? `${role.name} is in your interests` : `Add ${role.name} to my interests`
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
    </li>
  )
}

/**
 * The roles of the whole catalogue the resume fits best, technical or not, whichever roles the
 * student chose. The scores are the rule engine's readiness; this only ranks them.
 */
export function BestFitSection({ detail }: { detail: AnalysisDetail }) {
  const catalogue = useRoles()
  const interests = useCareerInterests()
  const save = useSaveCareerInterests()

  const ranked = detail.effective.bestFit ?? detail.result.bestFit
  const mine = new Set(interests.data?.roleSlugs ?? [])
  const groups = new Map((catalogue.data ?? []).map((r) => [r.slug, r.group]))
  const chosenSlugs = new Set(detail.targetRoles.map((r) => r.slug))
  const chosen: ChosenRole[] = detail.effective.roles
    .filter((r) => chosenSlugs.has(r.roleId))
    .map((r) => ({ roleId: r.roleId, name: r.name, score: r.score, group: groups.get(r.roleId) }))
  const weakest = weakestChosen(chosen)

  const add = (slug: string) =>
    save.mutate([...mine, slug], {
      onError: () => toast.error('That role could not be added. Try again.'),
    })

  let body
  if (ranked === undefined) {
    body = (
      <EmptyState
        icon={Target}
        title="No best-fit list for this analysis"
        description="It was made before best-fit roles existed. Re-run the analysis to see them."
      />
    )
  } else if (ranked.length === 0) {
    body = (
      <EmptyState
        icon={Target}
        title="No role fits yet"
        description="None of the skills found in this resume appear in the skills any role asks for."
      />
    )
  } else {
    body = (
      <div className="space-y-3 p-4">
        <div className="space-y-1">
          {bestFitLines(ranked[0]!, chosen).map((line) => (
            <p key={line} className="text-base text-text">
              {line}
            </p>
          ))}
          {weakest && (
            <p className="text-sm text-text-muted">
              Weakest of your chosen roles: {weakest.name} ({Math.round(weakest.score)}%).
            </p>
          )}
        </div>
        <ul aria-label="Best-fit roles" className="grid gap-3 md:grid-cols-3">
          {ranked.map((role) => (
            <BestFitCard
              key={role.roleId}
              role={role}
              interested={mine.has(role.roleId)}
              saving={save.isPending || !interests.isSuccess}
              onAdd={() => add(role.roleId)}
            />
          ))}
        </ul>
      </div>
    )
  }

  return (
    <Section
      title="Best-fit roles"
      icon={Target}
      tone="primary"
      description="The roles of the whole catalogue your resume fits best, by the same readiness score."
    >
      {body}
    </Section>
  )
}
