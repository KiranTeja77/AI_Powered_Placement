import { ListChecks, ListTodo } from 'lucide-react'
import { Link } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState } from '@/components/ErrorState'
import { Section } from '@/components/Section'
import { StatusBadge } from '@/components/StatusBadge'
import { Skeleton } from '@/components/ui/skeleton'
import { useRecommendations } from '@/lib/api/roadmap-queries'
import { formatMinutes } from '@/lib/format'
import { KIND_LABEL, PRIORITY } from './taskMeta'

/** The next few tasks from the student's roadmap, each with the reason it is on the list. */
export function RecommendationsCard() {
  const next = useRecommendations()
  let body
  if (next.isLoading) {
    body = (
      <div role="status" aria-label="Loading next steps" className="space-y-2 p-3">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    )
  } else if (next.isError) {
    body = <ErrorState title="Next steps could not be loaded" onRetry={() => void next.refetch()} />
  } else if ((next.data ?? []).length === 0) {
    body = (
      <EmptyState
        icon={ListTodo}
        title="No next steps yet"
        description="Set up your roadmap and the most useful tasks for you appear here, each with its reason."
        action={
          <Link to="/s/roadmap" className="text-base text-primary hover:underline">
            Set up your roadmap
          </Link>
        }
      />
    )
  } else {
    body = (
      <ul className="divide-y divide-border">
        {(next.data ?? []).map((item) => (
          <li key={item.taskId} className="px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <Link to={item.to} className="text-base font-medium text-primary hover:underline">
                {item.title}
              </Link>
              <span className="shrink-0 text-sm text-text-muted tabular-nums">
                {formatMinutes(item.minutes)}
              </span>
            </div>
            <p className="mt-0.5 text-sm text-text-muted">{item.reason}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-text-muted">
              <span>{KIND_LABEL[item.kind]}</span>
              <StatusBadge
                tone={PRIORITY[item.priority].tone}
                label={PRIORITY[item.priority].label}
              />
              {item.overdue && <StatusBadge tone="warning" label={`From week ${item.week}`} />}
            </div>
          </li>
        ))}
      </ul>
    )
  }
  return (
    <Section
      title="Next best actions"
      icon={ListChecks}
      tone="primary"
      action={
        <Link to="/s/roadmap" className="text-base text-primary hover:underline">
          Open roadmap
        </Link>
      }
    >
      {body}
    </Section>
  )
}
