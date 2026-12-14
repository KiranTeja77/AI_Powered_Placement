import { ReadinessGauge } from '@/components/ReadinessGauge'
import type { Quality, RoleReadiness } from '@/lib/api/resume-types'
import type { Progress } from './useProgress'
import { ProgressNote } from './ProgressNote'
import { verdictFor } from './verdict'

/** One ring per target role with a one-line verdict, then the resume quality ring. */
export function ScoreHeader({
  roles,
  quality,
  progress,
  fits,
}: {
  roles: RoleReadiness[]
  fits: ReadonlyMap<string, number>
  quality: Quality | null
  progress: Progress | null
}) {
  const shown = [...roles].sort((a, b) => b.score - a.score).slice(0, 4)
  return (
    <section
      aria-label="Scores"
      className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(auto-fit,minmax(260px,1fr))]"
    >
      {shown.map((role) => (
        <div
          key={role.roleId}
          className="flex items-center gap-4 rounded-md border border-border bg-surface p-4"
        >
          <ReadinessGauge value={role.score} size="lg" label={`${role.name} readiness`} />
          <div className="min-w-0">
            <p className="text-sm text-text-muted">Readiness</p>
            <h2 className="text-md font-semibold text-text">{role.name}</h2>
            <p className="mt-1 text-base text-text">{verdictFor(role)}</p>
            {fits.has(role.roleId) && (
              <p className="mt-1 text-sm text-text-muted">
                Meaning-level fit{' '}
                <span className="font-medium text-text tabular-nums">
                  {fits.get(role.roleId)!.toFixed(2)}
                </span>
              </p>
            )}
            <ProgressNote progress={progress} roleId={role.roleId} />
          </div>
        </div>
      ))}
      {quality && (
        <div className="flex items-center gap-4 rounded-md border border-border bg-surface p-4">
          <ReadinessGauge value={quality.score} size="lg" label="Resume quality" />
          <div className="min-w-0">
            <p className="text-sm text-text-muted">Resume quality</p>
            <h2 className="text-md font-semibold text-text">How it is written</h2>
            <ul className="mt-2 space-y-1">
              {quality.scores.map((s) => (
                <li key={s.group} className="flex items-center gap-2 text-sm text-text-muted">
                  <span className="w-28 truncate">{s.label}</span>
                  <span className="h-1.5 w-16 overflow-hidden rounded-full bg-border">
                    <span
                      className="block h-full bg-primary"
                      style={{ width: `${Math.round(s.score)}%` }}
                    />
                  </span>
                  <span className="tabular-nums">{Math.round(s.score)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  )
}
