import { formatDay, formatPoints } from '../format'
import type { Progress } from './useProgress'

/** "+12 points since 3 Dec", with the skills that are new since then. Nothing if there is no earlier analysis. */
export function ProgressNote({ progress, roleId }: { progress: Progress | null; roleId: string }) {
  const delta = progress?.deltas[roleId]
  if (!progress || delta === undefined) return null
  const sign = delta > 0 ? '+' : delta < 0 ? '−' : ''
  return (
    <div className="mt-2 text-sm text-text-muted">
      <p
        className={
          delta > 0 ? 'font-medium text-success-text' : delta < 0 ? 'font-medium text-danger' : ''
        }
      >
        {delta === 0
          ? `No change since ${formatDay(progress.since)}`
          : `${sign}${formatPoints(Math.abs(delta))} points since ${formatDay(progress.since)}`}
      </p>
      {progress.newSkills.length > 0 && (
        <p>
          New: {progress.newSkills.slice(0, 5).join(', ')}
          {progress.newSkills.length > 5 ? ` and ${progress.newSkills.length - 5} more` : ''}
        </p>
      )}
    </div>
  )
}
