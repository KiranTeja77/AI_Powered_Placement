import { PenLine } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState } from '@/components/ErrorState'
import { Section } from '@/components/Section'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useMarkAnswer, usePendingMarking } from '@/lib/api/assessment-queries'
import type { PendingAnswer } from '@/lib/api/assessment-types'
import { describeError } from '@/lib/api/errors'

function MarkRow({ item, assessmentId }: { item: PendingAnswer; assessmentId: string }) {
  const mark = useMarkAnswer(assessmentId)
  const [value, setValue] = useState('')
  const awarded = Number(value)
  const valid =
    value.trim() !== '' && Number.isFinite(awarded) && awarded >= 0 && awarded <= item.marks
  const inputId = `mark-${item.attemptId}-${item.questionId}`
  return (
    <li className="space-y-2 px-4 py-3">
      <p className="text-base font-medium text-text">{item.questionText}</p>
      <p className="text-sm text-text-muted">
        {item.studentName} ({item.rollNo}) wrote:{' '}
        <span className="text-text">{item.response.join(' ') || 'No answer'}</span>
      </p>
      {item.acceptedAnswers.length > 0 && (
        <p className="text-sm text-text-muted">
          Accepted answers: <span className="text-text">{item.acceptedAnswers.join(', ')}</span>
        </p>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <div className="grid gap-1">
          <label htmlFor={inputId} className="text-sm text-text-muted">
            Marks, out of {item.marks}
          </label>
          <Input
            id={inputId}
            inputMode="decimal"
            className="w-28"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-invalid={value !== '' && !valid}
          />
        </div>
        <Button
          variant="secondary"
          disabled={!valid || mark.isPending}
          onClick={() =>
            mark.mutate(
              { attemptId: item.attemptId, questionId: item.questionId, awarded },
              {
                onSuccess: () => toast.success('Marks saved'),
                onError: (e) => toast.error(`The marks could not be saved. ${describeError(e)}`),
              },
            )
          }
        >
          Save marks
        </Button>
      </div>
      {value !== '' && !valid && (
        <p role="alert" className="text-sm text-danger-text">
          Enter a number from 0 to {item.marks}.
        </p>
      )}
    </li>
  )
}

/** Short answers that wait for a teacher. Saving marks updates the student's score at once. */
export function MarkingSection({ assessmentId }: { assessmentId: string }) {
  const pending = usePendingMarking(assessmentId)
  return (
    <Section
      title="Short answers to mark"
      icon={PenLine}
      tone="accent"
      description="Students see their score without these until you mark them."
    >
      {pending.isLoading ? (
        <div role="status" aria-label="Loading answers" className="space-y-2 p-4">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : pending.isError ? (
        <ErrorState title="Answers could not be loaded" onRetry={() => void pending.refetch()} />
      ) : (pending.data ?? []).length === 0 ? (
        <EmptyState
          icon={PenLine}
          title="Nothing to mark"
          description="Short answers appear here after students submit them."
        />
      ) : (
        <ul className="divide-y divide-border">
          {pending.data!.map((p) => (
            <MarkRow key={`${p.attemptId}-${p.questionId}`} item={p} assessmentId={assessmentId} />
          ))}
        </ul>
      )}
    </Section>
  )
}
