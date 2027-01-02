import type { ColumnDef } from '@tanstack/react-table'
import { ShieldCheck } from 'lucide-react'
import { DataTable } from '@/components/DataTable'
import { EmptyState } from '@/components/EmptyState'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import type { ProctorAttemptDetail, ProctorAttemptRow } from '@/lib/api/assessment-types'
import { ReviewPanel } from './ReviewPanel'

const LEVEL = { off: 'Off', basic: 'Basic', strict: 'Strict' } as const
const OUTCOME = {
  no_issue: { tone: 'success', label: 'No issue' },
  needs_discussion: { tone: 'warning', label: 'Needs discussion' },
  escalate: { tone: 'danger', label: 'Escalated' },
} as const

interface ProctoringReviewProps {
  attempts: ProctorAttemptRow[]
  loading?: boolean
  error?: boolean
  onRetry?: () => void
  selectedId: string | null
  onSelect: (id: string) => void
  detail: ProctorAttemptDetail | null
  detailLoading?: boolean
  tests: { id: string; title: string }[]
  assessmentId: string
  onAssessmentChange: (id: string) => void
}

/** The attempts of proctored tests beside the detail of the selected one. */
export function ProctoringReview({
  attempts,
  loading,
  error,
  onRetry,
  selectedId,
  onSelect,
  detail,
  detailLoading,
  tests,
  assessmentId,
  onAssessmentChange,
}: ProctoringReviewProps) {
  const columns: ColumnDef<ProctorAttemptRow, unknown>[] = [
    {
      accessorKey: 'studentName',
      header: 'Student',
      cell: ({ row }) => (
        <span className="flex flex-wrap items-center gap-2">
          {row.original.studentName}
          {row.original.exempt && <StatusBadge tone="neutral" label="Exempt" />}
        </span>
      ),
    },
    {
      accessorKey: 'rollNo',
      header: 'Roll no',
      cell: ({ row }) => <span className="font-mono text-sm">{row.original.rollNo}</span>,
    },
    { accessorKey: 'assessmentTitle', header: 'Assessment' },
    { accessorKey: 'level', header: 'Level', cell: ({ row }) => LEVEL[row.original.level] },
    {
      accessorKey: 'warnings',
      header: 'Warnings',
      meta: { numeric: true },
      cell: ({ row }) => `${row.original.warnings} of ${row.original.warningLimit}`,
    },
    { accessorKey: 'eventCount', header: 'Events', meta: { numeric: true } },
    {
      accessorKey: 'autoSubmitted',
      header: 'Auto-submitted',
      cell: ({ row }) =>
        row.original.autoSubmitted ? <StatusBadge tone="warning" label="Yes" /> : 'No',
    },
    {
      accessorKey: 'outcome',
      header: 'Review',
      cell: ({ row }) => {
        const o = row.original.outcome
        return o ? (
          <StatusBadge tone={OUTCOME[o].tone} label={OUTCOME[o].label} />
        ) : (
          <StatusBadge tone="neutral" label="Not reviewed" />
        )
      },
    },
    {
      id: 'open',
      header: () => <span className="sr-only">Review</span>,
      enableSorting: false,
      cell: ({ row }) => (
        <Button
          variant={row.original.id === selectedId ? 'primary' : 'secondary'}
          size="sm"
          aria-pressed={row.original.id === selectedId}
          onClick={() => onSelect(row.original.id)}
        >
          Review<span className="sr-only"> {row.original.studentName}</span>
        </Button>
      ),
    },
  ]

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="proctor-test" className="text-sm font-medium text-text">
            Test
          </label>
          <select
            id="proctor-test"
            value={assessmentId}
            onChange={(e) => onAssessmentChange(e.target.value)}
            className="h-9 rounded-sm border border-border bg-surface px-2 text-base text-text"
          >
            <option value="">All tests</option>
            {tests.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </div>
        <DataTable
          columns={columns}
          data={attempts}
          loading={loading}
          error={error}
          onRetry={onRetry}
          searchLabel="Search attempts"
          empty={
            <EmptyState
              icon={ShieldCheck}
              title="Nothing to review"
              description="Attempts of proctored tests appear here with their events once students have taken them."
            />
          }
        />
      </div>
      <ReviewPanel
        row={attempts.find((a) => a.id === selectedId) ?? null}
        detail={detail}
        loading={detailLoading}
      />
    </div>
  )
}
