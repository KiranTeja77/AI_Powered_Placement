import { ChevronLeft, ChevronRight, Flag } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { TakeQuestion } from '@/lib/api/assessment-types'
import { AnswerInput } from './AnswerInput'

interface QuestionCardProps {
  question: TakeQuestion
  position: number
  total: number
  values: string[]
  flagged: boolean
  onChange: (values: string[]) => void
  onFlag: () => void
  onPrevious: () => void
  onNext: () => void
  onSubmit: () => void
}

/** One question with its answer control, the review flag and the previous and next buttons. */
export function QuestionCard({
  question,
  position,
  total,
  values,
  flagged,
  onChange,
  onFlag,
  onPrevious,
  onNext,
  onSubmit,
}: QuestionCardProps) {
  return (
    <section
      aria-label={`Question ${position}`}
      className="rounded-md border border-border bg-surface"
    >
      <div className="space-y-4 p-4">
        <p className="text-sm text-text-muted">
          {question.section} · {question.marks} {question.marks === 1 ? 'mark' : 'marks'}
        </p>
        <p id={`prompt-${question.id}`} className="text-base font-medium text-text">
          {question.prompt}
        </p>
        <AnswerInput question={question} values={values} onChange={onChange} />
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" aria-pressed={flagged} onClick={onFlag}>
            <Flag className={flagged ? 'fill-warning text-warning-text' : undefined} />
            {flagged ? 'Marked for review' : 'Mark for review'}
          </Button>
          {values.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => onChange([])}>
              Clear answer
            </Button>
          )}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-border p-3">
        <Button variant="secondary" disabled={position === 1} onClick={onPrevious}>
          <ChevronLeft /> Previous
        </Button>
        {position < total ? (
          <Button variant="secondary" onClick={onNext}>
            Next <ChevronRight />
          </Button>
        ) : (
          <Button onClick={onSubmit}>Review and submit</Button>
        )}
      </div>
    </section>
  )
}
