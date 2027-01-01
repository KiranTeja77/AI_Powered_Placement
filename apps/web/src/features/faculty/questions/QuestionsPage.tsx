import type { ColumnDef } from '@tanstack/react-table'
import { ListChecks, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { DataTable } from '@/components/DataTable'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { SelectField } from '@/components/SelectField'
import { StatusBadge, type StatusTone } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { useQuestionBank } from '@/lib/api/assessment-queries'
import type { QuestionRow, ReviewStatus } from '@/lib/api/assessment-types'
import { DIFFICULTIES, QUESTION_TYPES } from './schemas'

const ALL = 'all'

const REVIEW: Record<ReviewStatus, { label: string; tone: StatusTone }> = {
  draft: { label: 'Draft', tone: 'neutral' },
  in_review: { label: 'In review', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
  retired: { label: 'Retired', tone: 'neutral' },
}

const label = (list: readonly { value: string; label: string }[], value: string) =>
  list.find((o) => o.value === value)?.label ?? value

const QUESTION_COLUMNS: ColumnDef<QuestionRow, unknown>[] = [
  {
    accessorKey: 'text',
    header: 'Question',
    cell: ({ row }) => (
      <Link to={`/f/questions/${row.original.id}`} className="text-primary hover:underline">
        {row.original.text}
      </Link>
    ),
  },
  { accessorKey: 'topic', header: 'Topic' },
  {
    accessorKey: 'difficulty',
    header: 'Difficulty',
    cell: ({ row }) => label(DIFFICULTIES, row.original.difficulty),
  },
  {
    accessorKey: 'type',
    header: 'Type',
    cell: ({ row }) => label(QUESTION_TYPES, row.original.type),
  },
  { accessorKey: 'marks', header: 'Marks', meta: { numeric: true } },
  {
    accessorKey: 'status',
    header: 'Review status',
    cell: ({ row }) => {
      const s = REVIEW[row.original.status]
      return <StatusBadge tone={s.tone} label={s.label} />
    },
  },
]

const withAll = (word: string, list: readonly { value: string; label: string }[]) => [
  { value: ALL, label: word },
  ...list,
]

export default function QuestionsPage() {
  const navigate = useNavigate()
  const [topic, setTopic] = useState(ALL)
  const [difficulty, setDifficulty] = useState(ALL)
  const [type, setType] = useState(ALL)
  const [status, setStatus] = useState(ALL)
  const bank = useQuestionBank({
    difficulty: difficulty === ALL ? undefined : difficulty,
    type: type === ALL ? undefined : type,
    status: status === ALL ? undefined : status,
  })
  const rows = useMemo(() => bank.data?.items ?? [], [bank.data])

  const topics = useMemo(
    () => [...new Set(rows.map((q) => q.topic))].sort().map((t) => ({ value: t, label: t })),
    [rows],
  )
  const filtered = rows.filter((q) => topic === ALL || q.topic === topic)

  return (
    <>
      <PageHeader
        wide
        breadcrumbs={[{ label: 'Home', to: '/f' }, { label: 'Question bank' }]}
        title="Question bank"
        description="Questions you can add to assessments, and their review status."
        action={
          <Button asChild>
            <Link to="/f/questions/new">
              <Plus /> New question
            </Link>
          </Button>
        }
      />
      <div>
        <DataTable
          columns={QUESTION_COLUMNS}
          data={filtered}
          loading={bank.isLoading}
          error={bank.isError}
          onRetry={() => void bank.refetch()}
          onRowClick={(q) => navigate(`/f/questions/${q.id}`)}
          filtersActive={topic !== ALL || difficulty !== ALL || type !== ALL || status !== ALL}
          onClearFilters={() => {
            setTopic(ALL)
            setDifficulty(ALL)
            setType(ALL)
            setStatus(ALL)
          }}
          searchLabel="Search questions"
          filters={
            <>
              <SelectField
                label="Topic"
                hideLabel
                value={topic}
                onChange={setTopic}
                options={withAll('All topics', topics)}
                className="w-full sm:w-44"
              />
              <SelectField
                label="Difficulty"
                hideLabel
                value={difficulty}
                onChange={setDifficulty}
                options={withAll('All difficulties', DIFFICULTIES)}
                className="w-full sm:w-44"
              />
              <SelectField
                label="Type"
                hideLabel
                value={type}
                onChange={setType}
                options={withAll('All types', QUESTION_TYPES)}
                className="w-full sm:w-56"
              />
              <SelectField
                label="Review status"
                hideLabel
                value={status}
                onChange={setStatus}
                options={withAll(
                  'All statuses',
                  Object.entries(REVIEW).map(([value, { label }]) => ({ value, label })),
                )}
                className="w-full sm:w-44"
              />
            </>
          }
          empty={
            <EmptyState
              icon={ListChecks}
              title="No questions yet"
              description="Questions you write appear here with their topic, difficulty and review status."
              action={
                <Button asChild>
                  <Link to="/f/questions/new">New question</Link>
                </Button>
              }
            />
          }
        />
      </div>
    </>
  )
}
