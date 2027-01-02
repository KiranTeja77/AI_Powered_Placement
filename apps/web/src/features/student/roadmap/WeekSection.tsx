import { CalendarDays } from 'lucide-react'
import { Section } from '@/components/Section'
import { Progress } from '@/components/ui/progress'
import type { RoadmapTask, RoadmapWeek } from '@/lib/api/roadmap-types'
import { formatDate, formatMinutes } from '@/lib/format'
import { TaskRow } from './TaskRow'

/** One week: planned against done, then its tasks. */
export function WeekSection({
  week,
  tip,
  busy,
  onToggle,
}: {
  week: RoadmapWeek
  /** A checked AI tip for this week, when notes are on. */
  tip?: string
  busy?: boolean
  onToggle: (task: RoadmapTask, done: boolean) => void
}) {
  const percent =
    week.plannedMinutes === 0 ? 0 : Math.round((week.doneMinutes / week.plannedMinutes) * 100)
  return (
    <Section
      title={`Week ${week.week}${week.current ? ', this week' : ''}`}
      icon={CalendarDays}
      tone={week.current ? 'primary' : 'teal'}
      description={`From ${formatDate(week.startsOn)}`}
      action={
        <span className="text-sm text-text-muted tabular-nums">
          {week.doneCount} of {week.taskCount} done, {formatMinutes(week.doneMinutes)} of{' '}
          {formatMinutes(week.plannedMinutes)}
        </span>
      }
    >
      <Progress
        value={percent}
        aria-label={`Week ${week.week} progress`}
        className="rounded-none"
      />
      {tip && (
        <p className="border-b border-border bg-surface-muted px-4 py-2 text-sm text-text">
          <span className="font-medium">Tip:</span> {tip}
        </p>
      )}
      {week.tasks.length === 0 ? (
        <p className="px-4 py-3 text-sm text-text-muted">Nothing planned for this week.</p>
      ) : (
        <ul className="divide-y divide-border">
          {week.tasks.map((task) => (
            <TaskRow key={task.id} task={task} busy={busy} onToggle={onToggle} />
          ))}
        </ul>
      )}
    </Section>
  )
}
