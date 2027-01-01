import { FileX } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { ErrorState } from '@/components/ErrorState'
import { Skeleton } from '@/components/ui/skeleton'
import type { QuestionDetail } from '@/lib/api/assessment-types'
import { isMissing } from '@/lib/api/errors'
import { useQuestion } from '@/lib/api/assessment-queries'
import { QuestionForm } from './QuestionForm'
import { toValues } from './mapping'

/** Create a question, or edit one when the route has an id. */
export default function QuestionFormPage() {
  const { id } = useParams()
  const existing = useQuestion(id)
  const editing = Boolean(id)
  const title = editing ? 'Edit question' : 'New question'
  const crumbs = [
    { label: 'Home', to: '/f' },
    { label: 'Question bank', to: '/f/questions' },
    { label: title },
  ]

  if (editing && existing.isLoading) {
    return (
      <div role="status" aria-label="Loading question" className="max-w-3xl space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }
  if (editing && existing.isError && !isMissing(existing.error)) {
    return (
      <>
        <PageHeader breadcrumbs={crumbs} title={title} />
        <div className="max-w-3xl rounded-md border border-border bg-surface">
          <ErrorState
            title="This question could not be loaded"
            onRetry={() => void existing.refetch()}
          />
        </div>
      </>
    )
  }
  if (editing && !existing.data) {
    return (
      <>
        <PageHeader breadcrumbs={crumbs} title={title} />
        <div className="max-w-3xl rounded-md border border-border bg-surface">
          <EmptyState
            icon={FileX}
            title="Question not found"
            description="This question does not exist or you cannot edit it."
            action={
              <Link to="/f/questions" className="text-base text-primary hover:underline">
                Back to the question bank
              </Link>
            }
          />
        </div>
      </>
    )
  }

  return (
    <>
      <PageHeader
        breadcrumbs={crumbs}
        title={title}
        description="Every field is checked before saving. The answer and explanation are shown to students after they submit."
      />
      <QuestionForm
        key={existing.data?.id ?? 'new'}
        id={id}
        initial={existing.data ? toValues(existing.data) : undefined}
        readOnlyReason={readOnlyReason(existing.data)}
      />
    </>
  )
}

function readOnlyReason(q: QuestionDetail | undefined): string | undefined {
  if (!q || q.editable) return undefined
  if (q.source === 'seed')
    return 'This is a starter question. It is read only, but you can use it in assessments.'
  if (q.usedIn > 0)
    return 'This question is in an assessment that students have started, so it can no longer be changed. Retire it instead.'
  return 'Only the person who wrote this question can change it.'
}
