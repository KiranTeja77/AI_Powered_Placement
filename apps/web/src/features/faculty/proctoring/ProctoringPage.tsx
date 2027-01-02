import { Info } from 'lucide-react'
import { useState } from 'react'
import { PageHeader } from '@/components/PageHeader'
import {
  useFacultyAssessments,
  useProctorAttempt,
  useProctorAttempts,
} from '@/lib/api/assessment-queries'
import { ExemptionsPanel } from './ExemptionsPanel'
import { ProctoringReview } from './ProctoringReview'

/** The visible reminder that sits on every proctoring screen. */
export function SignalsNote() {
  return (
    <p
      role="note"
      className="mb-4 flex max-w-3xl items-start gap-2 rounded-md border border-border bg-surface-muted px-3 py-2 text-base text-text"
    >
      <Info className="mt-0.5 size-4 shrink-0 text-text-muted" aria-hidden="true" />
      Alerts are signals for review, not proof of misconduct.
    </p>
  )
}

export default function ProctoringPage() {
  const tests = useFacultyAssessments()
  const [assessmentId, setAssessmentId] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const queue = useProctorAttempts(assessmentId || undefined)
  const detail = useProctorAttempt(selected)
  return (
    <>
      <PageHeader
        wide
        breadcrumbs={[{ label: 'Home', to: '/f' }, { label: 'Integrity reports' }]}
        title="Integrity reports"
        description="What the browser noticed during proctored tests, for a person to look at. Events need human review."
      />
      <SignalsNote />
      <div className="space-y-6">
        <ProctoringReview
          attempts={queue.data ?? []}
          loading={queue.isLoading}
          error={queue.isError}
          onRetry={() => void queue.refetch()}
          selectedId={selected}
          onSelect={setSelected}
          detail={detail.data ?? null}
          detailLoading={Boolean(selected) && detail.isLoading}
          tests={(tests.data ?? []).map((t) => ({ id: t.id, title: t.title }))}
          assessmentId={assessmentId}
          onAssessmentChange={(id) => {
            setAssessmentId(id)
            setSelected(null)
          }}
        />
        {assessmentId && <ExemptionsPanel assessmentId={assessmentId} />}
      </div>
    </>
  )
}
