import type { ColumnDef } from '@tanstack/react-table'
import { Code, Plus } from 'lucide-react'
import { useNavigate, Link } from 'react-router'
import { DataTable } from '@/components/DataTable'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { useManagedProblems } from '@/lib/api/coding-queries'
import type { AdminProblemRow } from '@/lib/api/coding-types'
import { DIFFICULTY_TONE, cap, topicLabel } from '@/features/student/practice/labels'

/** The problem list for staff. `base` is where this area lives: /f/problems or /admin/problems. */
export default function ProblemsPage({ base, home }: { base: string; home: string }) {
  const navigate = useNavigate()
  const problems = useManagedProblems()
  const columns: ColumnDef<AdminProblemRow, unknown>[] = [
    {
      accessorKey: 'title',
      header: 'Problem',
      cell: ({ row }) => (
        <Link to={`${base}/${row.original.id}`} className="text-primary hover:underline">
          {row.original.title}
        </Link>
      ),
    },
    {
      accessorKey: 'difficulty',
      header: 'Difficulty',
      cell: ({ row }) => (
        <StatusBadge
          tone={DIFFICULTY_TONE[row.original.difficulty]}
          label={cap(row.original.difficulty)}
        />
      ),
    },
    {
      accessorKey: 'topics',
      header: 'Topics',
      cell: ({ row }) => row.original.topics.map(topicLabel).join(', '),
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => (
        <StatusBadge
          tone={row.original.status === 'published' ? 'success' : 'neutral'}
          label={row.original.status === 'published' ? 'Published' : 'Draft'}
        />
      ),
    },
    {
      id: 'tests',
      header: 'Tests',
      meta: { numeric: true },
      cell: ({ row }) => `${row.original.sampleTests} sample, ${row.original.hiddenTests} hidden`,
    },
    { accessorKey: 'submissions', header: 'Submissions', meta: { numeric: true } },
    {
      accessorKey: 'source',
      header: 'Source',
      cell: ({ row }) => (row.original.source === 'seed' ? 'Starter set' : 'Written by staff'),
    },
  ]
  return (
    <>
      <PageHeader
        wide
        breadcrumbs={[{ label: 'Home', to: home }, { label: 'Coding problems' }]}
        title="Coding problems"
        description="Problems students practise on. Hidden tests are only ever shown here."
        action={
          <Button asChild>
            <Link to={`${base}/new`}>
              <Plus /> New problem
            </Link>
          </Button>
        }
      />
      <DataTable
        columns={columns}
        data={problems.data ?? []}
        loading={problems.isLoading}
        error={problems.isError}
        onRetry={() => void problems.refetch()}
        onRowClick={(p) => navigate(`${base}/${p.id}`)}
        searchLabel="Search problems"
        empty={
          <EmptyState
            icon={Code}
            title="No problems yet"
            description="Problems you write appear here, with their tests and how many students have submitted."
          />
        }
      />
    </>
  )
}
