import type { AnalysisDetail } from '@/lib/api/resume-types'
import { formatDateTime, formatPercent } from '../format'
import { verdictFor } from './verdict'

/**
 * A one-page summary that exists only on paper: hidden on screen, and the only thing shown when
 * the page is printed (see the print rules in index.css). No resume text, only the findings.
 */
export function PrintReport({
  detail,
  studentName,
}: {
  detail: AnalysisDetail
  studentName: string
}) {
  const { effective, result } = detail
  const roles = [...effective.roles].sort((a, b) => b.score - a.score).slice(0, 3)
  const strong = effective.skills.filter((s) => s.grade === 'applied').map((s) => s.name)
  const gaps =
    roles[0]?.items.filter((i) => i.status === 'missing' && i.importance !== 'bonus') ?? []
  const fixes = (result.quality?.checks ?? []).filter((c) => !c.passed && c.severity !== 'low')

  return (
    <div className="print-report hidden text-text print:block">
      <h1 className="text-[22px] font-semibold">Resume report</h1>
      <p className="text-sm">
        {studentName} · analyzed {formatDateTime(detail.createdAt)}
      </p>

      <h2 className="mt-4 text-md font-semibold">Readiness</h2>
      <ul className="mt-1 space-y-0.5 text-base">
        {roles.map((r) => (
          <li key={r.roleId}>
            <strong>{r.name}</strong>: {formatPercent(r.score)}. {verdictFor(r)}.
          </li>
        ))}
      </ul>

      {result.quality && (
        <>
          <h2 className="mt-4 text-md font-semibold">
            Resume quality: {Math.round(result.quality.score)} out of 100
          </h2>
          <ul className="mt-1 text-base">
            {result.quality.scores.map((s) => (
              <li key={s.group}>
                {s.label}: {Math.round(s.score)}
              </li>
            ))}
          </ul>
        </>
      )}

      <h2 className="mt-4 text-md font-semibold">Skills shown in use</h2>
      <p className="text-base">
        {strong.length ? strong.join(', ') : 'None found in projects or experience.'}
      </p>

      {gaps.length > 0 && (
        <>
          <h2 className="mt-4 text-md font-semibold">Skills to add for {roles[0]?.name}</h2>
          <p className="text-base">{gaps.map((g) => g.name).join(', ')}</p>
        </>
      )}

      {fixes.length > 0 && (
        <>
          <h2 className="mt-4 text-md font-semibold">What to fix first</h2>
          <ul className="mt-1 list-disc pl-5 text-base">
            {fixes.slice(0, 6).map((c) => (
              <li key={c.id}>{c.message}</li>
            ))}
          </ul>
        </>
      )}

      <p className="mt-6 text-sm text-text-muted">
        Produced by the PlaceWise resume analyzer with fixed rules. It only reports what your resume
        says.
      </p>
    </div>
  )
}
