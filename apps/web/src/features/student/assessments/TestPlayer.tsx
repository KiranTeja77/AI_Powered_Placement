import { useCallback, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { studentApi } from '@/lib/api/assessment-api'
import type { AttemptView, SubmitResult } from '@/lib/api/assessment-types'
import { describeError } from '@/lib/api/errors'
import { toast } from 'sonner'
import { FullscreenWarning, MonitoringBanner } from './MonitoringBanner'
import { QuestionCard } from './QuestionCard'
import { QuestionPalette } from './QuestionPalette'
import { SubmitDialog } from './SubmitDialog'
import { PlayerHeader } from './PlayerHeader'
import { PausedDialog } from './proctoring/PausedDialog'
import { ProctoringPanel } from './proctoring/ProctoringPanel'
import { useFaceCheck } from './proctoring/useFaceCheck'
import { useProctoring } from './proctoring/useProctoring'
import { useAutosave } from './useAutosave'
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
  const state = attempt.proctoring
  const watched = state.level !== 'off'
  const fullscreenExpected = expectFullscreen || watched
  const proctoring = useProctoring({
    attemptId: attempt.attemptId,
    state,
    questionNo: index + 1,
    expectFullscreen: fullscreenExpected,
    onClosed: closed,
  })
  const { setPaused, report } = proctoring
  const replaced = useCallback(() => setPaused(true), [setPaused])
  const save = useAutosave(attempt.attemptId, attempt.answers, closed, {
    sessionId: proctoring.sessionId,
    onReplaced: replaced,
  })
  // The camera check only runs in a strict test, and only where the student did not fall back to basic.
  const camera = useFaceCheck({
    enabled: state.level === 'strict' && !state.cameraFallback && !proctoring.paused,
    onEvent: report,
  })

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

  return (
    <div className="max-w-5xl space-y-3">
      <PlayerHeader
        title={attempt.title}
        saveState={save.state}
        position={index + 1}
        total={questions.length}
        secondsLeft={left}
      />

      {watched ? (
        <ProctoringPanel
          state={attempt.proctoring}
          warnings={proctoring.warnings}
          warning={proctoring.warning}
          cameraStatus={camera.status}
          videoRef={camera.videoRef}
        />
      ) : (
        monitored && <MonitoringBanner />
      )}
      {(watched || monitored) &&
        fullscreenExpected &&
        fullscreen.supported &&
        !fullscreen.active && <FullscreenWarning onReturn={() => void fullscreen.enter()} />}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_260px]">
        <QuestionCard
          question={question}
          position={index + 1}
          total={questions.length}
          values={values}
          flagged={isFlagged}
          onChange={(next) => save.setAnswer(question.id, next)}
          onFlag={() => save.setFlag(question.id, !isFlagged)}
          onPrevious={() => setIndex((i) => i - 1)}
          onNext={() => setIndex((i) => i + 1)}
          onSubmit={() => setConfirming(true)}
        />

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

      <PausedDialog open={proctoring.paused} onTakeOver={() => void proctoring.takeOver()} />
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
