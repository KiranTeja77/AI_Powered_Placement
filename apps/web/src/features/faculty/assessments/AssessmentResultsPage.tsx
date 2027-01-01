import type { ColumnDef } from '@tanstack/react-table'
import { Users } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { DataTable } from '@/components/DataTable'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { Section } from '@/components/Section'
import { StatusBadge } from '@/components/StatusBadge'
import { useAssessmentAttempts, useFacultyAssessment } from '@/lib/api/assessment-queries'
import type { AttemptRow } from '@/lib/api/assessment-types'
import { formatDateTime } from '@/lib/format'
import { MarkingSection } from './MarkingSection'

const STATUS = {
  in_progress: { label: 'In progress', tone: 'warning' },
  submitted: { label: 'Submitted', tone: 'success' },
  auto_submitted: { label: 'Time ran out', tone: 'neutral' },
} as const

const COLUMNS: ColumnDef<AttemptRow, unknown>[] = [
  { accessorKey: 'studentName', header: 'Student' },
  { accessorKey: 'rollNo', header: 'Roll number' },
  { accessorKey: 'attemptNo', header: 'Attempt', meta: { numeric: true } },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => {
      const s = STATUS[row.original.status]
      return <StatusBadge tone={s.tone} label={s.label} />
    },
  },
  {
    accessorKey: 'submittedAt',
    header: 'Submitted',
    cell: ({ row }) => (row.original.submittedAt ? formatDateTime(row.original.submittedAt) : '—'),
  },
  {
    accessorKey: 'score',
    header: 'Score',
    meta: { numeric: true },
    cell: ({ row }) =>
      row.original.score === null ? '—' : `${row.original.score} of ${row.original.maxScore}`,
  },
  { accessorKey: 'pendingCount', header: 'Waiting for marks', meta: { numeric: true } },
]

/** Who took an assessment and how they scored, plus the short answers still waiting for marks. */
export default function AssessmentResultsPage() {
  const { id = '' } = useParams()
  const assessment = useFacultyAssessment(id)
  const attempts = useAssessmentAttempts(id)
  return (
    <>
      <PageHeader
        wide
        breadcrumbs={[
          { label: 'Home', to: '/f' },
          { label: 'Assessments', to: '/f/assessments' },
          { label: 'Results' },
        ]}
        title={assessment.data?.title ?? 'Results'}
        description="Scores of every attempt. Marks from short answers are added as you save them."
        action={
          <Link to={`/f/assessments/${id}`} className="text-base text-primary hover:underline">
            Edit assessment
          </Link>
        }
      />
      <div className="space-y-6">
        <MarkingSection assessmentId={id} />
        <Section title="Attempts" icon={Users} tone="teal">
          <DataTable
            columns={COLUMNS}
            data={attempts.data ?? []}
            loading={attempts.isLoading}
            error={attempts.isError}
            onRetry={() => void attempts.refetch()}
            searchLabel="Search students"
            empty={
              <EmptyState
                icon={Users}
                title="No attempts yet"
                description="Students who start this assessment appear here with their score."
              />
            }
          />
        </Section>
      </div>
    </>
  )
}
