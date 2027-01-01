import { Code } from 'lucide-react'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState } from '@/components/ErrorState'
import { Section } from '@/components/Section'
import { Skeleton } from '@/components/ui/skeleton'
import { useCodingStats } from '@/lib/api/coding-queries'
import { cap, topicLabel } from '../practice/labels'

function Bar({ label, solved, total }: { label: string; solved: number; total: number }) {
  const width = total === 0 ? 0 : Math.round((solved / total) * 100)
  return (
    <li className="grid grid-cols-[9rem_1fr_4rem] items-center gap-3 px-4 py-2 text-sm">
      <span className="truncate text-text">{label}</span>
      <div className="h-2 overflow-hidden rounded-sm bg-surface-muted" aria-hidden="true">
        <div className="h-full bg-chart-3" style={{ width: `${width}%` }} />
      </div>
      <span className="text-right text-text-muted tabular-nums">
        {solved} of {total}
      </span>
    </li>
  )
}

/** Problems solved by difficulty and by topic. Shown only while coding practice is switched on. */
export function CodingProgress() {
  const stats = useCodingStats()
  const data = stats.data
  return (
    <Section
      title="Coding practice"
      icon={Code}
      tone="teal"
      description={
        data ? `${data.solved} of ${data.total} solved, ${data.streakDays} day streak` : undefined
      }
    >
      {stats.isLoading ? (
        <div className="space-y-2 p-4">
          <Skeleton className="h-6 w-full" />
          <Skeleton className="h-6 w-full" />
        </div>
      ) : stats.isError ? (
        <ErrorState onRetry={() => void stats.refetch()} />
      ) : !data || data.solved === 0 ? (
        <EmptyState
          icon={Code}
          title="No problems solved yet"
          description="Solve a coding problem and your counts by difficulty and topic appear here."
        />
      ) : (
        <div className="grid gap-4 py-2 md:grid-cols-2">
          <ul aria-label="Solved by difficulty">
            {['easy', 'medium', 'hard'].map((d) => (
              <Bar
                key={d}
                label={cap(d)}
                solved={data.byDifficulty[d]?.solved ?? 0}
                total={data.byDifficulty[d]?.total ?? 0}
              />
            ))}
          </ul>
          <ul aria-label="Solved by topic">
            {data.byTopic.map((t) => (
              <Bar key={t.topic} label={topicLabel(t.topic)} solved={t.solved} total={t.total} />
            ))}
          </ul>
        </div>
      )}
    </Section>
  )
}
