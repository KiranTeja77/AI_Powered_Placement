import type { ColumnDef } from '@tanstack/react-table'
import { CheckCircle2, Code, Flame, ListChecks, Target } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { DataTable } from '@/components/DataTable'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { SelectField } from '@/components/SelectField'
import { StatCard } from '@/components/StatCard'
import { StatusBadge } from '@/components/StatusBadge'
import { useProblems } from '@/lib/api/coding-queries'
import type { ProblemRow } from '@/lib/api/coding-types'
import { DIFFICULTY_TONE, cap, topicLabel } from './labels'

const ALL = 'all'
const DIFFICULTIES = [
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
]
const STATUSES = [
  { value: 'solved', label: 'Solved' },
  { value: 'unsolved', label: 'Not solved' },
]

const COLUMNS: ColumnDef<ProblemRow, unknown>[] = [
  {
    accessorKey: 'title',
    header: 'Problem',
    cell: ({ row }) => <span className="font-medium text-text">{row.original.title}</span>,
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
    id: 'status',
    header: 'Status',
    cell: ({ row }) =>
      row.original.solved ? (
        <StatusBadge tone="success" label="Solved" />
      ) : row.original.attempted ? (
        <StatusBadge tone="warning" label="Attempted" />
      ) : (
        <span className="text-text-muted">Not started</span>
      ),
  },
]

const withAll = (word: string, list: { value: string; label: string }[]) => [
  { value: ALL, label: word },
  ...list,
]

export default function ProblemListPage() {
  const navigate = useNavigate()
  const [difficulty, setDifficulty] = useState(ALL)
  const [topic, setTopic] = useState(ALL)
  const [solved, setSolved] = useState(ALL)
  const problems = useProblems({
    difficulty: difficulty === ALL ? undefined : difficulty,
    topic: topic === ALL ? undefined : topic,
    solved: solved === ALL ? undefined : solved,
  })
  const unfiltered = useProblems({})
  const topics = useMemo(
    () =>
      [...new Set((unfiltered.data?.items ?? []).flatMap((p) => p.topics))]
        .sort()
        .map((t) => ({ value: t, label: topicLabel(t) })),
    [unfiltered.data],
  )
  const data = problems.data

  return (
    <>
      <PageHeader
        wide
        breadcrumbs={[{ label: 'Home', to: '/s' }, { label: 'Coding practice' }]}
        title="Coding practice"
        description="Solve problems in Python, Java, C++ or JavaScript. Run your code on the samples, then submit it against hidden tests."
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Solved"
          icon={CheckCircle2}
          tone="success"
          value={unfiltered.data ? `${unfiltered.data.solved} of ${unfiltered.data.total}` : null}
          loading={unfiltered.isLoading}
        />
        <StatCard
          label="Day streak"
          icon={Flame}
          tone="accent"
          value={unfiltered.data?.streakDays ?? null}
          hint="Days in a row with a submission"
          loading={unfiltered.isLoading}
        />
        <StatCard
          label="Showing"
          icon={Target}
          tone="primary"
          value={data?.total ?? null}
          hint="Problems matching the filters"
          loading={problems.isLoading}
        />
      </div>
      <DataTable
        columns={COLUMNS}
        data={data?.items ?? []}
        loading={problems.isLoading}
        error={problems.isError}
        onRetry={() => void problems.refetch()}
        onRowClick={(p) => navigate(`/s/practice/coding/${p.id}`)}
        searchLabel="Search problems"
        filtersActive={difficulty !== ALL || topic !== ALL || solved !== ALL}
        onClearFilters={() => {
          setDifficulty(ALL)
          setTopic(ALL)
          setSolved(ALL)
        }}
        filters={
          <>
            <SelectField
              label="Difficulty"
              hideLabel
              value={difficulty}
              onChange={setDifficulty}
              options={withAll('All difficulties', DIFFICULTIES)}
              className="w-full sm:w-44"
            />
            <SelectField
              label="Topic"
              hideLabel
              value={topic}
              onChange={setTopic}
              options={withAll('All topics', topics)}
              className="w-full sm:w-44"
            />
            <SelectField
              label="Status"
              hideLabel
              value={solved}
              onChange={setSolved}
              options={withAll('Any status', STATUSES)}
              className="w-full sm:w-40"
            />
          </>
        }
        empty={
          <EmptyState
            icon={unfiltered.data?.total ? ListChecks : Code}
            title={unfiltered.data?.total ? 'No problems match' : 'No problems yet'}
            description={
              unfiltered.data?.total
                ? 'Change or clear the filters to see more problems.'
                : 'Published coding problems appear here with their difficulty and topics.'
            }
          />
        }
      />
    </>
  )
}
