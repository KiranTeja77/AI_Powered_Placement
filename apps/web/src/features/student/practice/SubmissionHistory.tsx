import { History } from 'lucide-react'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState } from '@/components/ErrorState'
import { Section } from '@/components/Section'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useSubmissions } from '@/lib/api/coding-queries'
import { formatDate } from '@/lib/format'
import { LANGUAGES, VERDICT } from './labels'

export function SubmissionHistory({
  problemId,
  onOpen,
}: {
  problemId: string
  onOpen: (submissionId: string) => void
}) {
  const history = useSubmissions(problemId)
  return (
    <Section title="Your submissions" icon={History} tone="violet">
      {history.isLoading ? (
        <div className="space-y-2 p-4">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      ) : history.isError ? (
        <ErrorState onRetry={() => void history.refetch()} />
      ) : (history.data ?? []).length === 0 ? (
        <EmptyState
          icon={History}
          title="No submissions yet"
          description="Each time you submit, the verdict and the code you sent are kept here."
        />
      ) : (
        <ul className="divide-y divide-border">
          {(history.data ?? []).map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-2 text-sm">
              <StatusBadge tone={VERDICT[s.verdict].tone} label={VERDICT[s.verdict].label} />
              <span className="text-text">
                {LANGUAGES.find((l) => l.value === s.language)?.label}
              </span>
              <span className="text-text-muted tabular-nums">
                {s.passed} of {s.total}
              </span>
              <span className="text-text-muted">{formatDate(s.createdAt)}</span>
              <Button
                variant="secondary"
                size="sm"
                className="ml-auto"
                onClick={() => onOpen(s.id)}
              >
                Load code
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}
