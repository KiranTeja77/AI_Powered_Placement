import { FileText } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState } from '@/components/ErrorState'
import { ReadinessGauge } from '@/components/ReadinessGauge'
import { StatusBadge } from '@/components/StatusBadge'
import { RelativeTime } from '@/components/table/RelativeTime'
import { TableFooter } from '@/components/table/TableFooter'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { AnalysisSummary } from '@/lib/api/resume-types'
import { DeleteAnalysisDialog } from './DeleteAnalysisDialog'
import { formatDateTime, formatPercent, pluralize } from './format'
import { useAnalyses } from './queries'

function rolesLabel(row: AnalysisSummary): string {
  return row.targetRoles.length === 0 ? 'All roles' : row.targetRoles.map((r) => r.name).join(', ')
}

function HistoryCard({ row }: { row: AnalysisSummary }) {
  return (
    <li className="flex flex-col gap-3 rounded-md border border-border bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-text-muted">
            <RelativeTime iso={row.createdAt} />
          </p>
          <p className="mt-0.5 truncate text-base font-medium text-text" title={rolesLabel(row)}>
            {rolesLabel(row)}
          </p>
          <p className="mt-0.5 text-sm text-text-muted">
            {row.topRole ? `Best match: ${row.topRole.name}` : 'No role comparison'}
          </p>
        </div>
        {row.topScore === null ? (
          <span className="text-sm text-text-muted">No score</span>
        ) : (
          <div className="text-center">
            <ReadinessGauge
              value={row.topScore}
              size="sm"
              label={`Best readiness${row.topRole ? ` for ${row.topRole.name}` : ''}`}
            />
            <span className="sr-only">{formatPercent(row.topScore)}</span>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm text-text-muted">
        <span>{pluralize(row.skillCount, 'skill')}</span>
        {row.edited && <StatusBadge tone="info" label="Edited" />}
      </div>
      <div className="mt-auto flex items-center justify-between border-t border-border pt-3">
        <Link
          to={`/s/resume/${row.id}`}
          className="text-base font-medium text-primary hover:underline"
        >
          Open<span className="sr-only"> analysis from {formatDateTime(row.createdAt)}</span>
        </Link>
        <DeleteAnalysisDialog
          id={row.id}
          trigger={
            <Button variant="ghost" size="sm" className="text-danger">
              Delete<span className="sr-only"> analysis from {formatDateTime(row.createdAt)}</span>
            </Button>
          }
        />
      </div>
    </li>
  )
}

/** The student's past analyses as cards, newest first, with server-side paging. */
export function HistoryCards() {
  const [page, setPage] = useState(0)
  const { data, isLoading, isError, refetch } = useAnalyses(page)

  let body
  if (isLoading) {
    body = (
      <div
        role="status"
        aria-label="Loading past analyses"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
      >
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-36 w-full" />
        ))}
      </div>
    )
  } else if (isError || !data) {
    body = (
      <div className="rounded-md border border-border bg-surface">
        <ErrorState title="Past analyses could not be loaded" onRetry={() => void refetch()} />
      </div>
    )
  } else if (data.totalItems === 0) {
    body = (
      <div className="rounded-md border border-border bg-surface">
        <EmptyState
          icon={FileText}
          title="No analyses yet"
          description="Your analyses will appear here after you analyze a resume."
        />
      </div>
    )
  } else {
    body = (
      <>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {data.items.map((row) => (
            <HistoryCard key={row.id} row={row} />
          ))}
        </ul>
        <div className="mt-3 rounded-md border border-border bg-surface">
          <TableFooter
            page={data.page}
            pageSize={data.size}
            total={data.totalItems}
            onPrevious={() => setPage((p) => Math.max(0, p - 1))}
            onNext={() => setPage((p) => p + 1)}
          />
        </div>
      </>
    )
  }

  return (
    <section aria-labelledby="history-heading">
      <h2 id="history-heading" className="mb-3 text-md font-semibold text-text">
        Past analyses
      </h2>
      {body}
    </section>
  )
}
