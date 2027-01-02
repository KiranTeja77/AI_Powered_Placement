import { Code } from 'lucide-react'
import { useParams } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState } from '@/components/ErrorState'
import { PageHeader } from '@/components/PageHeader'
import { Skeleton } from '@/components/ui/skeleton'
import { useProblem } from '@/lib/api/coding-queries'
import { isMissing } from '@/lib/api/errors'
import { CodingWorkspace } from './CodingWorkspace'
import { ProblemStatement } from './ProblemStatement'

export default function CodingPage() {
  const { id = '' } = useParams()
  const problem = useProblem(id)
  const detail = problem.data

  if (problem.isLoading) {
    return (
      <>
        <PageHeader
          breadcrumbs={[{ label: 'Home', to: '/s' }, { label: 'Coding practice' }]}
          title="Coding practice"
        />
        <Skeleton className="h-96 w-full" />
      </>
    )
  }
  if (problem.isError || !detail) {
    return (
      <>
        <PageHeader
          breadcrumbs={[
            { label: 'Home', to: '/s' },
            { label: 'Coding practice', to: '/s/practice' },
          ]}
          title="Coding practice"
        />
        {isMissing(problem.error) ? (
          <EmptyState
            icon={Code}
            title="Problem not found"
            description="It may have been unpublished. Pick another one from the list."
          />
        ) : (
          <ErrorState onRetry={() => void problem.refetch()} />
        )}
      </>
    )
  }

  return (
    <>
      <PageHeader
        wide
        breadcrumbs={[
          { label: 'Home', to: '/s' },
          { label: 'Coding practice', to: '/s/practice' },
          { label: detail.title },
        ]}
        title={detail.title}
        description="Run checks the sample tests. Submit checks the hidden tests as well."
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <ProblemStatement problem={detail} />
        <CodingWorkspace problem={detail} />
      </div>
    </>
  )
}
