import type { ResumeSkill } from '@/lib/api/resume-types'

/** Skills per category as horizontal bars: applied in a project or job, and only listed. */
export function CategoryBars({
  skills,
  removed,
}: {
  skills: ResumeSkill[]
  removed: ReadonlySet<string>
}) {
  const counts = new Map<string, { applied: number; listed: number }>()
  for (const s of skills) {
    if (s.status !== 'detected' || removed.has(s.id)) continue
    const row = counts.get(s.category) ?? { applied: 0, listed: 0 }
    if (s.grade === 'applied') row.applied += 1
    else row.listed += 1
    counts.set(s.category, row)
  }
  const rows = [...counts.entries()]
    .map(([category, c]) => ({ category, ...c, total: c.applied + c.listed }))
    .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category))
  if (rows.length === 0) return null
  const max = Math.max(...rows.map((r) => r.total))

  return (
    <section aria-labelledby="categories-heading" className="space-y-2">
      <h3 id="categories-heading" className="text-base font-semibold text-text">
        Skills by category
      </h3>
      <ul className="space-y-2">
        {rows.map((r) => (
          <li
            key={r.category}
            className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3"
          >
            <span className="truncate text-sm text-text" title={r.category}>
              {r.category}
            </span>
            <span
              role="img"
              aria-label={`${r.applied} applied, ${r.listed} only listed`}
              className="flex h-2.5 overflow-hidden rounded-full bg-border"
            >
              <span className="bg-success" style={{ width: `${(r.applied / max) * 100}%` }} />
              <span className="bg-warning" style={{ width: `${(r.listed / max) * 100}%` }} />
            </span>
            <span className="text-sm text-text-muted tabular-nums">
              {r.applied} applied · {r.listed} listed
            </span>
          </li>
        ))}
      </ul>
      <ul className="flex gap-4 text-sm text-text-muted">
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="size-2 rounded-full bg-success" />
          Applied in a project or job
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="size-2 rounded-full bg-warning" />
          Only listed
        </li>
      </ul>
    </section>
  )
}
