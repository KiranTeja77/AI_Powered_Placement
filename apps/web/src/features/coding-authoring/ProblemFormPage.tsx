import { FileX } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState } from '@/components/ErrorState'
import { PageHeader } from '@/components/PageHeader'
import { Skeleton } from '@/components/ui/skeleton'
import { useManagedProblem } from '@/lib/api/coding-queries'
import type { AdminProblemDetail } from '@/lib/api/coding-types'
import { isMissing } from '@/lib/api/errors'
import { ProblemForm } from './ProblemForm'
import { toValues } from './schema'

function reason(p: AdminProblemDetail | undefined): string | undefined {
  if (!p || p.editable) return undefined
  return p.source === 'seed'
    ? 'This is a starter problem. It is read only, so the hidden tests stay as they were written.'
    : 'Only the person who wrote this problem, or an admin, can change it.'
}

export default function ProblemFormPage({ base, home }: { base: string; home: string }) {
  const { id } = useParams()
  const existing = useManagedProblem(id)
  const editing = Boolean(id)
  const title = editing ? 'Edit problem' : 'New problem'
  const crumbs = [
    { label: 'Home', to: home },
    { label: 'Coding problems', to: base },
    { label: title },
  ]
  if (editing && existing.isLoading) {
    return (
      <div role="status" aria-label="Loading problem" className="max-w-3xl space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }
  if (editing && existing.isError && !isMissing(existing.error)) {
    return (
      <>
        <PageHeader breadcrumbs={crumbs} title={title} />
        <ErrorState
          title="This problem could not be loaded"
          onRetry={() => void existing.refetch()}
        />
      </>
    )
  }
  if (editing && !existing.data) {
    return (
      <>
        <PageHeader breadcrumbs={crumbs} title={title} />
        <EmptyState
          icon={FileX}
          title="Problem not found"
          description="This problem does not exist."
          action={
            <Link to={base} className="text-base text-primary hover:underline">
              Back to the problems
            </Link>
          }
        />
      </>
    )
  }
  return (
    <>
      <PageHeader
        breadcrumbs={crumbs}
        title={title}
        description="Every field is checked before saving. Hidden tests are never sent to students."
      />
      <ProblemForm
        key={existing.data?.id ?? 'new'}
        id={id}
        initial={existing.data ? toValues(existing.data) : undefined}
        readOnlyReason={reason(existing.data)}
        backTo={base}
      />
    </>
  )
}
