import { FileQuestion } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { useMutation } from '@tanstack/react-query'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState } from '@/components/ErrorState'
import { PageHeader } from '@/components/PageHeader'
import { Skeleton } from '@/components/ui/skeleton'
import { FEATURE } from '@/features/flags/keys'
import { useFeature } from '@/features/flags/useFeatures'
import { studentApi } from '@/lib/api/assessment-api'
import type { SubmitResult } from '@/lib/api/assessment-types'
import { ApiError, describeError } from '@/lib/api/errors'
import { useQueryClient } from '@tanstack/react-query'
import { TestPlayer } from './TestPlayer'

/** Starts the attempt, or picks up the open one after a refresh, and hands it to the player. */
export default function TakePage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const client = useQueryClient()
  const monitored = useFeature(FEATURE.proctoring)
  const resultsOn = useFeature(FEATURE.results)
  const start = useMutation({ mutationFn: () => studentApi.start(id) })
  const started = useRef(false)

  // Starting is safe to repeat: the server returns the attempt that is already open.
  const { mutate } = start
  useEffect(() => {
    if (started.current) return
    started.current = true
    mutate()
  }, [mutate])

  const finish = (result: SubmitResult | null) => {
    void client.invalidateQueries({ queryKey: ['assessments'] })
    void client.invalidateQueries({ queryKey: ['assessment', id] })
    const attemptId = result?.attemptId ?? start.data?.attemptId
    if (resultsOn && attemptId) navigate(`/s/results/${attemptId}`, { replace: true })
    else navigate('/s/assessments?tab=completed', { replace: true })
  }

  const crumbs = [
    { label: 'Home', to: '/s' },
    { label: 'Assessments', to: '/s/assessments' },
    { label: 'Assessment' },
  ]

  if (start.isPending || start.isIdle) {
    return (
      <div role="status" aria-label="Loading assessment" className="max-w-5xl space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }
  // A proctored test cannot begin without the consent screen (and the camera check, in a strict one).
  if (
    start.error instanceof ApiError &&
    (start.error.code === 'consent_required' || start.error.code === 'camera_required')
  ) {
    return <Navigate to={`/s/assessments/${id}/start`} replace />
  }
  if (start.isError) {
    const notAllowed = start.error instanceof ApiError && start.error.status !== 0
    return (
      <>
        <PageHeader breadcrumbs={crumbs} title="Assessment" />
        <div className="max-w-3xl rounded-md border border-border bg-surface">
          {notAllowed ? (
            <EmptyState
              icon={FileQuestion}
              title="This assessment cannot be started"
              description={describeError(start.error)}
              action={
                <Link to="/s/assessments" className="text-base text-primary hover:underline">
                  Back to assessments
                </Link>
              }
            />
          ) : (
            <ErrorState title="This assessment could not be loaded" onRetry={() => mutate()} />
          )}
        </div>
      </>
    )
  }
  const attempt = start.data
  if (attempt.status !== 'in_progress' || attempt.questions.length === 0) {
    return (
      <>
        <PageHeader breadcrumbs={crumbs} title={attempt.title} />
        <div className="max-w-3xl rounded-md border border-border bg-surface">
          <EmptyState
            icon={FileQuestion}
            title={
              attempt.questions.length === 0
                ? 'This assessment has no questions yet'
                : 'This attempt is already submitted'
            }
            description="Nothing more can be answered here."
            action={
              <Link to="/s/assessments" className="text-base text-primary hover:underline">
                Back to assessments
              </Link>
            }
          />
        </div>
      </>
    )
  }
  return (
    <TestPlayer
      attempt={attempt}
      monitored={monitored}
      expectFullscreen={attempt.proctoring.level !== 'off'}
      onFinished={finish}
    />
  )
}
