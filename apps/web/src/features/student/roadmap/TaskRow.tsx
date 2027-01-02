import { ExternalLink } from 'lucide-react'
import { Link } from 'react-router'
import { StatusBadge } from '@/components/StatusBadge'
import { Checkbox } from '@/components/ui/checkbox'
import type { RoadmapTask } from '@/lib/api/roadmap-types'
import { formatMinutes } from '@/lib/format'
import { KIND_LABEL, PRIORITY, taskPath } from './taskMeta'

/** One task: a tick box, the title, why it is there, and where to do it. */
export function TaskRow({
  task,
  busy,
  onToggle,
}: {
  task: RoadmapTask
  busy?: boolean
  onToggle: (task: RoadmapTask, done: boolean) => void
}) {
  const done = task.status === 'done'
  const auto = done && task.doneBy === 'auto'
  const id = `task-${task.id}`
  const path = taskPath(task)
  const priority = PRIORITY[task.priority]
  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <Checkbox
        id={id}
        className="mt-1"
        checked={done}
        disabled={busy || auto}
        onCheckedChange={(v) => onToggle(task, v === true)}
      />
      <div className="min-w-0 flex-1">
        <label
          htmlFor={id}
          className={
            done
              ? 'text-base font-medium text-text-muted line-through'
              : 'text-base font-medium text-text'
          }
        >
          {task.title}
        </label>
        <p className="mt-0.5 text-sm text-text-muted">
          <span className="font-medium">Why:</span> {task.reason}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          {path && (
            <Link to={path} className="text-primary hover:underline">
              Open
            </Link>
          )}
          {task.links.map((link) =>
            link.internal ? (
              <Link key={link.url} to={link.url} className="text-primary hover:underline">
                {link.title}
              </Link>
            ) : (
              <a
                key={link.url}
                href={link.url}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 text-primary hover:underline"
              >
                {link.title}
                <ExternalLink aria-hidden className="size-3" />
                <span className="sr-only">(opens another site)</span>
              </a>
            ),
          )}
          {auto && <span className="text-text-muted">Done from your activity</span>}
          {task.movedFrom !== null && !done && (
            <span className="text-text-muted">Moved from week {task.movedFrom}</span>
          )}
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center sm:gap-3">
        <span className="text-sm text-text-muted">{KIND_LABEL[task.kind]}</span>
        <StatusBadge tone={priority.tone} label={priority.label} />
        <span className="text-sm text-text-muted tabular-nums">{formatMinutes(task.minutes)}</span>
      </div>
    </li>
  )
}
