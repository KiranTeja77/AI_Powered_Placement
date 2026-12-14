import { Check, Minus, X } from 'lucide-react'
import { ReadinessGauge } from '@/components/ReadinessGauge'
import type { JdMatchDetail, JdRequirement, JdStatus } from '@/lib/api/resume-types'
import { cn } from '@/lib/utils'
import { pluralize } from '../format'

const ICON = { matched: Check, partial: Minus, missing: X } as const
const LABEL: Record<JdStatus, string> = {
  matched: 'Used in your resume',
  partial: 'Listed only',
  missing: 'Not in your resume',
}
const TONE: Record<JdStatus, string> = {
  matched: 'border-success/30 bg-success-subtle text-success-text',
  partial: 'border-warning/30 bg-warning-subtle text-warning-text',
  missing: 'border-danger/30 bg-danger-subtle text-danger-text',
}

function Requirements({ title, items }: { title: string; items: JdRequirement[] }) {
  if (items.length === 0) return null
  return (
    <section aria-label={title} className="space-y-2">
      <h4 className="text-sm font-medium text-text-muted">{title}</h4>
      <ul className="divide-y divide-border rounded-md border border-border">
        {items.map((req) => {
          const Icon = ICON[req.status]
          return (
            <li key={req.skillId} className="space-y-1 px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-sm',
                    TONE[req.status],
                  )}
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                  {req.name}
                </span>
                <span className="text-sm text-text-muted">{LABEL[req.status]}</span>
              </div>
              <p className="text-sm text-text-muted">
                <span className="sr-only">From the job description: </span>“
                {req.sentence.replace(/^[-•*]\s*/, '')}”
              </p>
              {req.semanticBest && (
                <p className="text-sm text-text-muted" data-testid="closest-sentence">
                  <span className="font-medium text-text">Closest in your resume</span> (
                  {req.semanticBest.similarity.toFixed(2)}): “
                  {req.semanticBest.sentence.replace(/^[-•*]\s*/, '')}”
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** A saved match: the gauge, what the job asks for with the sentence it came from, and extras. */
export function JdMatchResult({ match }: { match: JdMatchDetail }) {
  const { result } = match
  const must = result.requirements.filter((r) => r.level === 'must')
  const nice = result.requirements.filter((r) => r.level === 'nice')
  const missing = result.requirements.filter((r) => r.status === 'missing' && r.level === 'must')
  const listedOnly = must.filter((r) => r.status === 'partial')
  const verdict =
    result.requirements.length === 0
      ? 'No skills from the catalogue were found in this job description.'
      : missing.length === 0
        ? listedOnly.length === 0
          ? 'Your resume uses every must-have skill in this job description.'
          : `No must-have skill is missing, but ${listedOnly.length} ${listedOnly.length === 1 ? 'is' : 'are'} only listed. Show them in a project.`
        : `${pluralize(missing.length, 'must-have skill')} missing: ${missing
            .slice(0, 3)
            .map((m) => m.name)
            .join(', ')}${missing.length > 3 ? ' and more' : ''}.`
  return (
    <div className="space-y-5" data-testid="jd-result">
      <div className="flex items-center gap-4">
        <ReadinessGauge value={result.matchPercent} size="lg" label="Job match" />
        <div className="min-w-0">
          <h3 className="text-md font-semibold text-text">Job match</h3>
          <p className="text-base text-text-muted">{verdict}</p>
          <p className="text-sm text-text-muted">
            A must-have counts 2 points and a nice-to-have 1. Skills used in your projects count in
            full, listed ones half.
          </p>
          {typeof result.semanticSimilarity === 'number' && (
            <p className="text-sm text-text-muted" data-testid="jd-similarity">
              Meaning-level similarity of the whole resume and this job description:{' '}
              <span className="font-medium text-text tabular-nums">
                {result.semanticSimilarity.toFixed(2)}
              </span>{' '}
              (0 to 1). It is shown beside the match, not in it.
            </p>
          )}
        </div>
      </div>
      <Requirements title="Must have" items={must} />
      <Requirements title="Nice to have" items={nice} />
      {result.extra.length > 0 && (
        <section aria-label="Extra skills" className="space-y-2">
          <h4 className="text-sm font-medium text-text-muted">
            Skills you have that this job does not ask for
          </h4>
          <ul className="flex flex-wrap gap-1.5">
            {result.extra.map((e) => (
              <li
                key={e.skillId}
                className="rounded-sm border border-border bg-surface-muted px-2 py-0.5 text-sm text-text"
              >
                {e.name}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
