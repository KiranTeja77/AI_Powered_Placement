import type { ColumnDef } from '@tanstack/react-table'
import { Code, Eye, MoreHorizontal, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { DataTable } from '@/components/DataTable'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { SelectField } from '@/components/SelectField'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { useAdminSubmissions, useManagedProblems } from '@/lib/api/coding-queries'
import type { AdminSubmissionRow } from '@/lib/api/coding-types'
import { formatDateTime } from '@/lib/format'
import { LANGUAGES, VERDICT } from '@/features/student/practice/labels'
import { CodeDialog, DeleteSubmissionDialog } from './SubmissionDialogs'

const ALL = 'all'
const VERDICTS = Object.entries(VERDICT).map(([value, v]) => ({ value, label: v.label }))

export default function SubmissionsPage() {
  const [student, setStudent] = useState('')
  const [problemId, setProblemId] = useState(ALL)
  const [verdict, setVerdict] = useState(ALL)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [viewing, setViewing] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<AdminSubmissionRow | null>(null)
  const problems = useManagedProblems()
  const submissions = useAdminSubmissions({
    student: student.trim() || undefined,
    problemId: problemId === ALL ? undefined : problemId,
    verdict: verdict === ALL ? undefined : verdict,
    from: from || undefined,
    to: to || undefined,
  })
  const active = student !== '' || problemId !== ALL || verdict !== ALL || from !== '' || to !== ''
  const data = submissions.data

  const columns = useMemo<ColumnDef<AdminSubmissionRow, unknown>[]>(
    () => [
      {
        accessorKey: 'studentName',
        header: 'Student',
        meta: { twoLine: true },
        cell: ({ row }) => (
          <div>
            <p className="text-text">{row.original.studentName}</p>
            <p className="text-sm text-text-muted">{row.original.studentEmail}</p>
          </div>
        ),
      },
      { accessorKey: 'problemTitle', header: 'Problem' },
      {
        accessorKey: 'language',
        header: 'Language',
        cell: ({ row }) => LANGUAGES.find((l) => l.value === row.original.language)?.label,
      },
      {
        accessorKey: 'verdict',
        header: 'Verdict',
        cell: ({ row }) => (
          <StatusBadge
            tone={VERDICT[row.original.verdict].tone}
            label={VERDICT[row.original.verdict].label}
          />
        ),
      },
      {
        id: 'tests',
        header: 'Tests passed',
        meta: { numeric: true },
        cell: ({ row }) => `${row.original.passed} of ${row.original.total}`,
      },
      {
        accessorKey: 'createdAt',
        header: 'Submitted',
        cell: ({ row }) => formatDateTime(row.original.createdAt),
      },
      {
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Actions for ${row.original.studentName}, ${row.original.problemTitle}`}
                onClick={(e) => e.stopPropagation()}
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setViewing(row.original.id)}>
                <Eye /> View code
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-danger-text"
                onSelect={() => setDeleting(row.original)}
              >
                <Trash2 /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ),
      },
    ],
    [],
  )

  return (
    <>
      <PageHeader
        wide
        breadcrumbs={[{ label: 'Home', to: '/admin' }, { label: 'Submissions' }]}
        title="Coding submissions"
        description="Every submission students have made. The code is visible to you and to the student who wrote it."
      />
      <DataTable
        columns={columns}
        data={data?.items ?? []}
        loading={submissions.isLoading}
        error={submissions.isError}
        onRetry={() => void submissions.refetch()}
        onRowClick={(r) => setViewing(r.id)}
        searchLabel="Search this page"
        filtersActive={active}
        onClearFilters={() => {
          setStudent('')
          setProblemId(ALL)
          setVerdict(ALL)
          setFrom('')
          setTo('')
        }}
        filters={
          <>
            <Input
              aria-label="Student"
              placeholder="Student name, email or roll no"
              value={student}
              onChange={(e) => setStudent(e.target.value)}
              className="w-full sm:w-64"
            />
            <SelectField
              label="Problem"
              hideLabel
              value={problemId}
              onChange={setProblemId}
              options={[
                { value: ALL, label: 'All problems' },
                ...(problems.data ?? []).map((p) => ({ value: p.id, label: p.title })),
              ]}
              className="w-full sm:w-52"
            />
            <SelectField
              label="Verdict"
              hideLabel
              value={verdict}
              onChange={setVerdict}
              options={[{ value: ALL, label: 'All verdicts' }, ...VERDICTS]}
              className="w-full sm:w-44"
            />
            <Input
              type="date"
              aria-label="From date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="w-full sm:w-40"
            />
            <Input
              type="date"
              aria-label="To date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="w-full sm:w-40"
            />
          </>
        }
        empty={
          <EmptyState
            icon={Code}
            title={active ? 'No submissions match' : 'No submissions yet'}
            description={
              active
                ? 'Change or clear the filters to see more.'
                : 'Each time a student submits code it is listed here with its verdict.'
            }
          />
        }
      />
      {data && data.total > data.items.length && (
        <p className="mt-2 text-sm text-text-muted">
          Showing the latest {data.items.length} of {data.total}. Use the filters to narrow them
          down.
        </p>
      )}
      <CodeDialog id={viewing} onClose={() => setViewing(null)} />
      <DeleteSubmissionDialog row={deleting} onClose={() => setDeleting(null)} />
    </>
  )
}
