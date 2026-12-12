import { Check } from 'lucide-react'
import { StatusBadge } from '@/components/StatusBadge'
import type { Priority, Quality, QualityCheck } from '@/lib/api/resume-types'
import { PRIORITY } from '../labels'

const RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 }

/** Four sub-score bars, then what to fix (worst first) and what is already fine. */
export function QualityTab({
  quality,
  onLocate,
}: {
  quality: Quality | null
  onLocate: (start: number, end: number) => void
}) {
  if (!quality) {
    return (
      <p className="rounded-md border border-border bg-surface px-4 py-6 text-base text-text-muted">
        This analysis was made before quality checks existed. Analyze the resume again to see them.
      </p>
    )
  }
  const failed = quality.checks
    .filter((c) => !c.passed)
    .sort((a, b) => RANK[a.severity] - RANK[b.severity] || (a.start ?? 0) - (b.start ?? 0))
  const passed = quality.checks.filter((c) => c.passed)

  const row = (c: QualityCheck) => {
    const here = c.start !== null && c.end !== null
    return (
      <li key={c.id} className="flex items-start gap-3 py-2.5">
        <div className="min-w-0 flex-1">
          <StatusBadge tone={PRIORITY[c.severity].tone} label={PRIORITY[c.severity].label} />
          <p className="mt-1 text-base text-text">{c.message}</p>
        </div>
        {here && (
          <button
            type="button"
            onClick={() => onLocate(c.start!, c.end!)}
            className="shrink-0 text-sm text-primary hover:underline"
          >
            Show in resume<span className="sr-only">: {c.message}</span>
          </button>
        )}
      </li>
    )
  }

  return (
    <div className="space-y-5">
      <ul className="space-y-2">
        {quality.scores.map((s) => (
          <li key={s.group} className="grid grid-cols-[8rem_1fr_2.5rem] items-center gap-3">
            <span className="text-sm text-text">{s.label}</span>
            <span
              role="img"
              aria-label={`${s.label}: ${Math.round(s.score)} out of 100`}
              className="h-2 overflow-hidden rounded-full bg-border"
            >
              <span className="block h-full bg-primary" style={{ width: `${s.score}%` }} />
            </span>
            <span className="text-right text-sm text-text-muted tabular-nums">
              {Math.round(s.score)}
            </span>
          </li>
        ))}
      </ul>
      <section aria-labelledby="fix-heading">
        <h3 id="fix-heading" className="text-base font-semibold text-text">
          To improve
        </h3>
        {failed.length === 0 ? (
          <p className="mt-1 text-base text-text-muted">Nothing to fix. Every check passed.</p>
        ) : (
          <ul className="divide-y divide-border">{failed.map(row)}</ul>
        )}
      </section>
      {passed.length > 0 && (
        <details>
          <summary className="cursor-pointer text-base text-primary">
            {passed.length} checks passed
          </summary>
          <ul className="mt-2 space-y-1">
            {passed.map((c) => (
              <li key={c.id} className="flex items-start gap-2 text-sm text-text-muted">
                <Check className="mt-0.5 size-3.5 shrink-0 text-success-text" aria-hidden="true" />
                {c.message}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
