import { ChevronLeft, ChevronRight, CloudCheck, CloudOff, Flag, Loader, Timer } from 'lucide-react'
import { useCallback, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { studentApi } from '@/lib/api/assessment-api'
import type { AttemptView, SubmitResult } from '@/lib/api/assessment-types'
import { describeError } from '@/lib/api/errors'
import { formatClock } from '@/lib/format'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import { AnswerInput } from './AnswerInput'
import { FullscreenWarning, MonitoringBanner } from './MonitoringBanner'
import { QuestionPalette } from './QuestionPalette'
import { SubmitDialog } from './SubmitDialog'
import { useAutosave, type SaveState } from './useAutosave'
import { useCountdown } from './useCountdown'
import { useFullscreen } from './useFullscreen'

export interface TestPlayerProps {
  attempt: AttemptView
  /** Show the monitoring notice. Only where proctoring is switched on. */
  monitored?: boolean
  /** Warn when the student is not in full screen. Off where full screen was never requested. */
  expectFullscreen?: boolean
  /** Runs once the server has scored the attempt, whether the student or the clock ended it. */
  onFinished: (result: SubmitResult | null) => void
}

const SAVE_TEXT: Record<SaveState, { label: string; icon: typeof CloudCheck }> = {
  saved: { label: 'All answers saved', icon: CloudCheck },
  saving: { label: 'Saving', icon: Loader },
  error: { label: 'Not saved, trying again', icon: CloudOff },
}

/**
 * The timed question screen. Answers are saved to the server as they change, and the time left comes
 * from the server's deadline, so a refresh resumes exactly where the student was.
 */
export function TestPlayer({
  attempt,
  monitored = false,
  expectFullscreen = false,
  onFinished,
}: TestPlayerProps) {
  const { questions } = attempt
  const [index, setIndex] = useState(0)
  const [confirming, setConfirming] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const finished = useRef(false)
  const fullscreen = useFullscreen()

  // The attempt was closed by the server (time ran out somewhere else): go and see the result.
  const closed = useCallback(() => {
    if (finished.current) return
    finished.current = true
    onFinished(null)
  }, [onFinished])
  const save = useAutosave(attempt.attemptId, attempt.answers, closed)

  const submit = useCallback(async () => {
    if (finished.current) return
    setConfirming(false)
    setSubmitting(true)
    try {
      await save.flush()
      const result = await studentApi.submit(attempt.attemptId)
      finished.current = true
      onFinished(result)
    } catch (error) {
      setSubmitting(false)
      toast.error(`The assessment could not be submitted. ${describeError(error)}`)
    }
  }, [attempt.attemptId, onFinished, save])

  const secondsLeft = useMemo(
    () =>
      Math.max(
        0,
        Math.round((Date.parse(attempt.deadlineAt) - Date.parse(attempt.serverNow)) / 1000),
      ),
    [attempt.deadlineAt, attempt.serverNow],
  )
  const left = useCountdown(secondsLeft, () => void submit())

  const question = questions[index]!
  const values = save.answers[question.id] ?? []
  const answered = useMemo(
    () =>
      new Set(
        Object.entries(save.answers)
          .filter(([, v]) => v.some((x) => x.trim() !== ''))
          .map(([id]) => id),
      ),
    [save.answers],
  )
  const isFlagged = save.flagged.has(question.id)
  const lowTime = left <= 300
  const { label, icon: SaveIcon } = SAVE_TEXT[save.state]

  return (
    <div className="max-w-5xl space-y-3">
      <div className="sticky top-14 z-10 -mx-1 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-bg px-1 py-2">
        <h1 className="min-w-0 truncate text-lg font-semibold text-text">{attempt.title}</h1>
        <div className="flex flex-wrap items-center gap-3">
          <span
            className={cn(
              'flex items-center gap-1.5 text-sm',
              save.state === 'error' ? 'text-danger-text' : 'text-text-muted',
            )}
            role="status"
          >
            <SaveIcon className="size-4" aria-hidden="true" />
            {label}
          </span>
          <span className="text-sm text-text-muted">
            Question {index + 1} of {questions.length}
          </span>
          <span
            role="timer"
            aria-label={`Time left ${formatClock(left)}`}
            className={cn(
              'flex items-center gap-1.5 rounded-sm border px-2 py-1 text-base font-medium tabular-nums',
              lowTime ? 'border-danger text-danger' : 'border-border text-text',
            )}
          >
            <Timer className="size-4" aria-hidden="true" />
            {formatClock(left)}
          </span>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {left === 300 ? 'Five minutes left.' : left === 60 ? 'One minute left.' : ''}
      </p>

      {monitored && <MonitoringBanner />}
      {monitored && expectFullscreen && fullscreen.supported && !fullscreen.active && (
        <FullscreenWarning onReturn={() => void fullscreen.enter()} />
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_260px]">
        <section
          aria-label={`Question ${index + 1}`}
          className="rounded-md border border-border bg-surface"
        >
          <div className="space-y-4 p-4">
            <p className="text-sm text-text-muted">
              {question.section} · {question.marks} {question.marks === 1 ? 'mark' : 'marks'}
            </p>
            <p id={`prompt-${question.id}`} className="text-base font-medium text-text">
              {question.prompt}
            </p>
            <AnswerInput
              question={question}
              values={values}
              onChange={(next) => save.setAnswer(question.id, next)}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                aria-pressed={isFlagged}
                onClick={() => save.setFlag(question.id, !isFlagged)}
              >
                <Flag className={isFlagged ? 'fill-warning text-warning-text' : undefined} />
                {isFlagged ? 'Marked for review' : 'Mark for review'}
              </Button>
              {values.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => save.setAnswer(question.id, [])}
                >
                  Clear answer
                </Button>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-border p-3">
            <Button
              variant="secondary"
              disabled={index === 0}
              onClick={() => setIndex((i) => i - 1)}
            >
              <ChevronLeft /> Previous
            </Button>
            {index < questions.length - 1 ? (
              <Button variant="secondary" onClick={() => setIndex((i) => i + 1)}>
                Next <ChevronRight />
              </Button>
            ) : (
              <Button onClick={() => setConfirming(true)}>Review and submit</Button>
            )}
          </div>
        </section>

        <aside className="space-y-4">
          <QuestionPalette
            ids={questions.map((q) => q.id)}
            current={index}
            answered={answered}
            flagged={save.flagged}
            onGo={setIndex}
          />
          <Button className="w-full" disabled={submitting} onClick={() => setConfirming(true)}>
            Submit assessment
          </Button>
        </aside>
      </div>

      <SubmitDialog
        open={confirming}
        onOpenChange={setConfirming}
        answered={answered.size}
        flagged={save.flagged.size}
        total={questions.length}
        onConfirm={() => void submit()}
      />
    </div>
  )
}
