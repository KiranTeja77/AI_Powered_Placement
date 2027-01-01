import type { ColumnDef } from '@tanstack/react-table'
import { ClipboardList, Eye, Pencil, Plus, Trash2, Upload, Download } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { DataTable } from '@/components/DataTable'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { StatusBadge } from '@/components/StatusBadge'
import { RowActions } from '@/components/table/RowActions'
import { Button } from '@/components/ui/button'
import {
  useDeleteAssessment,
  useFacultyAssessments,
  usePublishAssessment,
} from '@/lib/api/assessment-queries'
import type { FacultyAssessmentRow } from '@/lib/api/assessment-types'
import { describeError } from '@/lib/api/errors'
import { formatDateTime } from '@/lib/format'
import { DeleteAssessmentDialog } from './DeleteAssessmentDialog'
import { TRACKS } from './schemas'

/** Students have attempted it: show the results. Otherwise there is nothing to read yet, so edit. */
const openTarget = (a: FacultyAssessmentRow) =>
  a.attempts > 0 ? `/f/assessments/${a.id}/results` : `/f/assessments/${a.id}`

const trackLabel = (t: string) => TRACKS.find((x) => x.value === t)?.label ?? t

/** Every assessment you created: publish, unpublish, edit, read the results, or delete it. */
export default function AssessmentsListPage() {
  const navigate = useNavigate()
  const list = useFacultyAssessments()
  const publish = usePublishAssessment()
  const remove = useDeleteAssessment()
  const [deleting, setDeleting] = useState<FacultyAssessmentRow | null>(null)

  const togglePublish = (a: FacultyAssessmentRow) =>
    publish.mutate(
      { id: a.id, publish: !a.published },
      {
        onSuccess: () =>
          toast.success(a.published ? 'Assessment unpublished' : 'Assessment published'),
        onError: (e) => toast.error(describeError(e)),
      },
    )

  const columns = useMemo<ColumnDef<FacultyAssessmentRow, unknown>[]>(
    () => [
      {
        accessorKey: 'title',
        header: 'Assessment',
        cell: ({ row }) => (
          <Link to={openTarget(row.original)} className="text-primary hover:underline">
            {row.original.title}
          </Link>
        ),
      },
      { accessorKey: 'track', header: 'Track', cell: ({ row }) => trackLabel(row.original.track) },
      { accessorKey: 'department', header: 'For' },
      {
        accessorKey: 'startsAt',
        header: 'Window',
        cell: ({ row }) =>
          `${formatDateTime(row.original.startsAt)} to ${formatDateTime(row.original.endsAt)}`,
      },
      { accessorKey: 'questionCount', header: 'Questions', meta: { numeric: true } },
      { accessorKey: 'totalMarks', header: 'Marks', meta: { numeric: true } },
      { accessorKey: 'attempts', header: 'Attempts', meta: { numeric: true } },
      {
        accessorKey: 'published',
        header: 'Status',
        cell: ({ row }) => (
          <StatusBadge
            tone={row.original.published ? 'success' : 'neutral'}
            label={row.original.published ? 'Published' : 'Draft'}
          />
        ),
      },
      {
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => {
          const a = row.original
          return (
            <RowActions
              label={a.title}
              actions={[
                { label: 'Edit', icon: Pencil, onSelect: () => navigate(`/f/assessments/${a.id}`) },
                {
                  label: 'Results and marking',
                  icon: Eye,
                  onSelect: () => navigate(`/f/assessments/${a.id}/results`),
                },
                {
                  label: a.published ? 'Unpublish' : 'Publish',
                  icon: a.published ? Download : Upload,
                  onSelect: () => togglePublish(a),
                },
                {
                  label: 'Delete',
                  icon: Trash2,
                  destructive: true,
                  onSelect: () => setDeleting(a),
                },
              ]}
            />
          )
        },
      },
    ],
    // togglePublish only reads stable mutation state
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [navigate],
  )

  return (
    <>
      <PageHeader
        wide
        breadcrumbs={[{ label: 'Home', to: '/f' }, { label: 'Assessments' }]}
        title="Assessments"
        description="Tests you have created, drafts and published, with their results."
        action={
          <Button asChild>
            <Link to="/f/assessments/new">
              <Plus /> New assessment
            </Link>
          </Button>
        }
      />
      <DataTable
        columns={columns}
        data={list.data ?? []}
        loading={list.isLoading}
        error={list.isError}
        onRetry={() => void list.refetch()}
        onRowClick={(a) => navigate(openTarget(a))}
        searchLabel="Search assessments"
        empty={
          <EmptyState
            icon={ClipboardList}
            title="No assessments yet"
            description="Assessments you create appear here. Drafts stay hidden from students until you publish them."
            action={
              <Button asChild>
                <Link to="/f/assessments/new">New assessment</Link>
              </Button>
            }
          />
        }
      />
      <DeleteAssessmentDialog
        title={deleting?.title ?? null}
        busy={remove.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => {
              toast.success('Assessment deleted')
              setDeleting(null)
            },
            onError: (e) => {
              toast.error(describeError(e))
              setDeleting(null)
            },
          })
        }
      />
    </>
  )
}
