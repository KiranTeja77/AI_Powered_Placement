import { Info, Tags } from 'lucide-react'
import { EmptyState } from '@/components/EmptyState'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { PredictedCategory, RoleReadiness } from '@/lib/api/resume-types'
import { AiLayersNote } from '../AiLayersNote'
import { formatPercent } from '../format'

const FIT_HELP =
  'Readiness counts the skills you show against what the role needs. Meaning-level fit only compares how alike the wording is, from 0 to 1. It is not a pass mark and it does not change readiness.'

/** The classifier's top three as bars (the first in the accent colour), and the words behind it. */
function CategoryPrediction({ prediction }: { prediction: PredictedCategory }) {
  const top = prediction.categories[0]
  return (
    <section aria-labelledby="category-heading" className="space-y-3">
      <div>
        <h3 id="category-heading" className="text-base font-semibold text-text">
          Field your resume reads like
        </h3>
        <p className="text-sm text-text-muted">
          From the words in the resume, by a model trained on public resumes.
        </p>
      </div>
      <ul className="space-y-2">
        {prediction.categories.map((c, i) => (
          <li
            key={c.label}
            className="grid grid-cols-[minmax(0,11rem)_1fr_3rem] items-center gap-3"
          >
            <span className="truncate text-sm text-text" title={c.label}>
              {c.label}
            </span>
            <span
              role="img"
              aria-label={`${c.label}: ${Math.round(c.probability * 100)} percent`}
              className="h-2.5 overflow-hidden rounded-full bg-border"
            >
              <span
                className={i === 0 ? 'block h-full bg-accent' : 'block h-full bg-primary'}
                style={{ width: `${Math.max(2, Math.round(c.probability * 100))}%` }}
              />
            </span>
            <span className="text-right text-sm text-text-muted tabular-nums">
              {Math.round(c.probability * 100)}%
            </span>
          </li>
        ))}
      </ul>
      {top && prediction.topWords.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-sm text-text-muted">Words that pushed toward {top.label}</p>
          <ul className="flex flex-wrap gap-1.5">
            {prediction.topWords.slice(0, 8).map((w) => (
              <li
                key={w.word}
                className="rounded-sm border border-border bg-surface-muted px-2 py-0.5 text-sm text-text"
              >
                {w.word}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-sm text-text-muted">{prediction.note}</p>
    </section>
  )
}

/** Rule readiness and meaning-level fit side by side, for each target role. */
function RoleFit({ roles, fits }: { roles: RoleReadiness[]; fits: ReadonlyMap<string, number> }) {
  const rows = [...roles].sort((a, b) => b.score - a.score)
  const anyFit = rows.some((r) => fits.has(r.roleId))
  return (
    <section aria-labelledby="fit-heading" className="space-y-2">
      <div className="flex items-center gap-1.5">
        <h3 id="fit-heading" className="text-base font-semibold text-text">
          Readiness and meaning-level fit
        </h3>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label="How readiness and meaning-level fit differ"
              className="rounded-sm text-text-muted hover:text-text focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none"
            >
              <Info className="size-4" aria-hidden="true" />
            </button>
          </TooltipTrigger>
          <TooltipContent>{FIT_HELP}</TooltipContent>
        </Tooltip>
      </div>
      <table className="w-full text-left text-sm">
        <thead className="text-text-muted">
          <tr className="border-b border-border">
            <th scope="col" className="py-1.5 pr-3 font-medium">
              Role
            </th>
            <th scope="col" className="py-1.5 pr-3 text-right font-medium">
              Readiness
            </th>
            <th scope="col" className="py-1.5 text-right font-medium">
              Meaning-level fit
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.roleId} className="border-b border-border last:border-0">
              <td className="py-2 pr-3 text-text">{r.name}</td>
              <td className="py-2 pr-3 text-right tabular-nums text-text">
                {formatPercent(r.score)}
              </td>
              <td className="py-2 text-right tabular-nums text-text">
                {fits.has(r.roleId) ? fits.get(r.roleId)!.toFixed(2) : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!anyFit && (
        <p className="text-sm text-text-muted">
          No meaning-level fit for this analysis. The layer was off when it was made.
        </p>
      )}
    </section>
  )
}

/** What the optional AI layers found, beside the rule-based report. */
export function AiInsightsTab({
  prediction,
  roles,
  fits,
}: {
  prediction: PredictedCategory | null | undefined
  roles: RoleReadiness[]
  fits: ReadonlyMap<string, number>
}) {
  return (
    <div className="space-y-8">
      {prediction ? (
        <CategoryPrediction prediction={prediction} />
      ) : (
        <section aria-labelledby="category-heading" className="rounded-md border border-border">
          <h3 id="category-heading" className="sr-only">
            Field your resume reads like
          </h3>
          <EmptyState
            icon={Tags}
            title="No field prediction"
            description="The classifier was off when this analysis was made, or the resume was too short for it."
          />
        </section>
      )}
      <RoleFit roles={roles} fits={fits} />
      <AiLayersNote />
    </div>
  )
}
