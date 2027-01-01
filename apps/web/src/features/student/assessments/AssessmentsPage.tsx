import type { ColumnDef } from '@tanstack/react-table'
import { CalendarClock, ClipboardCheck, ClipboardList, History, Lock } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { DataTable } from '@/components/DataTable'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { FEATURE } from '@/features/flags/keys'
import { useFeature } from '@/features/flags/useFeatures'
import { useAssessments } from '@/lib/api/assessment-queries'
import type { Assessment, AssessmentStatus } from '@/lib/api/assessment-types'
import { formatDateTime, formatMinutes } from '@/lib/format'

const TRACK_LABEL = {
  technical: 'Technical',
  aptitude: 'Aptitude',
  non_technical: 'Non-technical',
} as const

const TABS: {
  status: AssessmentStatus
  label: string
  emptyTitle: string
  emptyText: string
  icon: typeof ClipboardList
  action: string
}[] = [
  {
    status: 'available',
    label: 'Available',
    emptyTitle: 'Nothing to take right now',
    emptyText: 'Assessments that are open for you appear here with a Start button.',
    icon: ClipboardList,
    action: 'Start',
  },
  {
    status: 'upcoming',
    label: 'Upcoming',
    emptyTitle: 'No upcoming assessments',
    emptyText: 'Assessments scheduled for you appear here with their start time and duration.',
    icon: CalendarClock,
    action: 'Details',
  },
  {
    status: 'in_progress',
    label: 'In progress',
    emptyTitle: 'Nothing in progress',
    emptyText:
      'An assessment you have started but not submitted appears here so you can resume it.',
    icon: History,
    action: 'Resume',
  },
  {
    status: 'completed',
    label: 'Completed',
    emptyTitle: 'No completed assessments',
    emptyText: 'Finished assessments appear here with a link to the result and answer review.',
    icon: ClipboardCheck,
    action: 'View result',
  },
  {
    status: 'closed',
    label: 'Missed',
    emptyTitle: 'No missed assessments',
    emptyText: 'Assessments whose window closed before you started them are listed here.',
    icon: Lock,
    action: 'Details',
  },
]

function columnsFor(
  status: AssessmentStatus,
  action: string,
  resultsOn: boolean,
): ColumnDef<Assessment, unknown>[] {
  return [
    { accessorKey: 'title', header: 'Assessment' },
    { accessorKey: 'track', header: 'Track', cell: ({ row }) => TRACK_LABEL[row.original.track] },
    {
      accessorKey: 'startsAt',
      header: status === 'upcoming' || status === 'available' ? 'Opens' : 'Window',
      cell: ({ row }) => formatDateTime(row.original.startsAt),
    },
    {
      accessorKey: 'durationMinutes',
      header: 'Duration',
      meta: { numeric: true },
      cell: ({ row }) => formatMinutes(row.original.durationMinutes),
    },
    { accessorKey: 'questionCount', header: 'Questions', meta: { numeric: true } },
    {
      id: 'attempts',
      header: 'Attempts',
      meta: { numeric: true },
      cell: ({ row }) => `${row.original.attemptsUsed} of ${row.original.maxAttempts}`,
    },
    {
      id: 'open',
      header: () => <span className="sr-only">Open</span>,
      enableSorting: false,
      cell: ({ row }) => {
        const a = row.original
        if (status === 'completed' && !resultsOn) {
          return <span className="text-text-muted">Submitted</span>
        }
        if (status === 'upcoming' || status === 'closed') {
          return (
            <span className="text-text-muted">
              {status === 'upcoming' ? 'Not open yet' : 'Closed'}
            </span>
          )
        }
        const to =
          status === 'completed' && a.attemptId
            ? `/s/results/${a.attemptId}`
            : `/s/assessments/${a.id}/${status === 'in_progress' ? 'take' : 'start'}`
        // A test with attempts left sits under Available, so its earlier result is linked here.
        const earlier = status === 'available' && a.attemptsUsed > 0 && a.attemptId && resultsOn
        return (
          <span className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1">
            {earlier && (
              <Link to={`/s/results/${a.attemptId}`} className="text-primary hover:underline">
                Last result
                <span className="sr-only"> of {a.title}</span>
              </Link>
            )}
            <Link to={to} className="text-primary hover:underline">
              {a.attemptsUsed > 0 && status === 'available' ? 'Start another attempt' : action}
              <span className="sr-only"> {a.title}</span>
            </Link>
          </span>
        )
      },
    },
  ]
}

export default function AssessmentsPage() {
  const assessments = useAssessments()
  const resultsOn = useFeature(FEATURE.results)
  const [params, setParams] = useSearchParams()
  const requested = params.get('tab')
  const current = TABS.find((t) => t.status === requested)?.status ?? 'available'

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Home', to: '/s' }, { label: 'Assessments' }]}
        title="Assessments"
        description="Timed tests set by your faculty and the placement team."
      />
      <Tabs
        value={current}
        onValueChange={(tab) => setParams(tab === 'available' ? {} : { tab }, { replace: true })}
        className="max-w-5xl"
      >
        <TabsList aria-label="Assessment status" className="overflow-x-auto">
          {TABS.map((t) => (
            <TabsTrigger key={t.status} value={t.status} className="whitespace-nowrap">
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {TABS.map((t) => (
          <TabsContent key={t.status} value={t.status}>
            <DataTable
              columns={columnsFor(t.status, t.action, resultsOn)}
              data={(assessments.data ?? []).filter((a) => a.status === t.status)}
              loading={assessments.isLoading}
              error={assessments.isError}
              onRetry={assessments.refetch}
              searchLabel={`Search ${t.label.toLowerCase()} assessments`}
              empty={<EmptyState icon={t.icon} title={t.emptyTitle} description={t.emptyText} />}
            />
          </TabsContent>
        ))}
      </Tabs>
    </>
  )
}
