import { History } from 'lucide-react'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState } from '@/components/ErrorState'
import { Section } from '@/components/Section'
import { Skeleton } from '@/components/ui/skeleton'
import { formatRelative } from '@/lib/format'
import { describe } from './history'
import { useFeatureHistory } from './queries'

/** Who changed which switch, and when. The exact time is in the tooltip. */
export function HistoryPanel() {
  const history = useFeatureHistory()
  let body
  if (history.isLoading) {
    body = (
      <div role="status" aria-label="Loading history" className="space-y-2 p-4">
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-full" />
      </div>
    )
  } else if (history.isError) {
    body = <ErrorState title="History could not be loaded" onRetry={() => void history.refetch()} />
  } else if (!history.data || history.data.length === 0) {
    body = (
      <EmptyState
        icon={History}
        title="No changes yet"
        description="Every switch, role change and preset is listed here with who did it."
      />
    )
  } else {
    body = (
      <ul className="max-h-96 divide-y divide-border overflow-y-auto">
        {history.data.map((e) => (
          <li key={e.id} className="px-4 py-2.5 text-base">
            <p className="text-text">
              <span className="font-medium">{e.actor}</span> {describe(e)}
            </p>
            <p className="text-sm text-text-muted">
              <time dateTime={e.at} title={new Date(e.at).toLocaleString()}>
                {formatRelative(e.at)}
              </time>
              {typeof e.details.reason === 'string' ? `, ${e.details.reason}` : ''}
            </p>
          </li>
        ))}
      </ul>
    )
  }
  return (
    <Section title="Recent changes" icon={History} tone="teal">
      {body}
    </Section>
  )
}
