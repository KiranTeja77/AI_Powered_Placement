import { BookOpen, ClipboardCheck, Clock, ListChecks, Target } from 'lucide-react'
import { Link } from 'react-router'
import { PageHeader } from '@/components/PageHeader'
import { StatCard } from '@/components/StatCard'
import { StatusBadge } from '@/components/StatusBadge'
import { Progress } from '@/components/ui/progress'
import type { AnswerReview, AttemptResult } from '@/lib/api/assessment-types'
import { formatClock, percent } from '@/lib/format'
import { Section } from '@/components/Section'
import { MyEventsSection } from './MyEventsSection'

function verdictTone(a: AnswerReview) {
  if (a.yourAnswer === null) return 'warning'
  if (a.correct === null) return 'neutral'
  return a.correct ? 'success' : 'danger'
}

function verdictLabel(a: AnswerReview) {
  if (a.yourAnswer === null) return 'Not answered'
  if (a.correct === null) return 'Waiting for marks'
  return a.correct ? 'Correct' : 'Incorrect'
}

/** The result of one attempt: totals, accuracy by topic, the answer review and what to practise. */
export function ResultView({ result }: { result: AttemptResult }) {
  const accuracy = result.answers.every((a) => a.yourAnswer === null)
    ? null
    : result.accuracyPercent

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: 'Home', to: '/s' },
          { label: 'Assessments', to: '/s/assessments?tab=completed' },
          { label: 'Result' },
        ]}
        title={result.assessmentTitle}
        description="Your result and a review of every answer."
      />
      <div className="max-w-4xl space-y-6">
        {result.pendingCount > 0 && (
          <p
            role="status"
            className="rounded-md border border-border bg-warning-subtle px-4 py-3 text-base text-warning-text"
          >
            {result.pendingCount} short {result.pendingCount === 1 ? 'answer is' : 'answers are'}{' '}
            waiting for a teacher to mark. Your score will change when they do.
          </p>
        )}
        {result.autoSubmitted && (
          <p className="text-sm text-text-muted">
            The time ran out, so this attempt was submitted for you with the answers saved so far.
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <StatCard
            label="Score"
            icon={ClipboardCheck}
            tone="teal"
            value={`${result.score} of ${result.maxScore}`}
          />
          <StatCard
            label="Accuracy"
            icon={Target}
            tone="primary"
            value={accuracy === null ? null : `${accuracy}%`}
            hint="Of the questions marked so far"
          />
          <StatCard
            label="Time taken"
            icon={Clock}
            tone="accent"
            value={formatClock(result.timeSpentSeconds)}
          />
        </div>

        <Section title="Accuracy by topic" icon={Target} tone="primary">
          <ul className="divide-y divide-border">
            {result.topics.map((t) => (
              <li
                key={t.topic}
                className="grid gap-2 px-4 py-3 sm:grid-cols-[200px_1fr_auto] sm:items-center"
              >
                <span className="text-base text-text">{t.topic}</span>
                <Progress value={percent(t.correct, t.total)} aria-label={`${t.topic} accuracy`} />
                <span className="text-sm text-text-muted tabular-nums">
                  {t.correct} of {t.total} ({percent(t.correct, t.total)}%)
                </span>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Answer review" icon={ListChecks} tone="teal">
          <ol className="divide-y divide-border">
            {result.answers.map((a, i) => (
              <li key={a.questionId} className="space-y-1.5 px-4 py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="text-base font-medium text-text">
                    {i + 1}. {a.prompt}
                  </p>
                  <StatusBadge tone={verdictTone(a)} label={verdictLabel(a)} />
                </div>
                <p className="text-sm text-text-muted">
                  Your answer: <span className="text-text">{a.yourAnswer ?? 'None'}</span>
                </p>
                {a.correct !== true && (
                  <p className="text-sm text-text-muted">
                    Correct answer: <span className="text-text">{a.correctAnswer}</span>
                  </p>
                )}
                <p className="text-sm text-text-muted">
                  {a.awarded !== null && (
                    <span className="mr-2 text-text tabular-nums">
                      {a.awarded} of {a.marks} marks.
                    </span>
                  )}
                  {a.explanation}
                </p>
              </li>
            ))}
          </ol>
        </Section>

        <Section
          title="Recommended practice"
          icon={BookOpen}
          tone="accent"
          description="Where more practice would help most."
        >
          {result.recommended.length === 0 ? (
            <p className="px-4 py-6 text-base text-text-muted">
              No practice is recommended for this attempt.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {result.recommended.map((r) => (
                <li
                  key={r.topic}
                  className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3"
                >
                  <div>
                    <p className="text-base font-medium text-text">{r.topic}</p>
                    <p className="text-sm text-text-muted">{r.reason}</p>
                  </div>
                  <Link to={r.to} className="text-base text-primary hover:underline">
                    Practise
                    <span className="sr-only"> {r.topic}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <MyEventsSection attemptId={result.attemptId} />
      </div>
    </>
  )
}
