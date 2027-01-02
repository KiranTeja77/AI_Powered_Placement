import { Eye } from 'lucide-react'
import { Section } from '@/components/Section'
import { useMyEvents } from '@/lib/api/assessment-queries'
import { formatDateTime } from '@/lib/format'
import { EVENT_LABEL } from '../assessments/proctoring/events'

/**
 * What was noted while the student took a proctored test, listed once the attempt is over so nothing is
 * hidden from them. Shows nothing for a test without proctoring.
 */
export function MyEventsSection({ attemptId }: { attemptId: string }) {
  const { data } = useMyEvents(attemptId)
  if (!data || data.level === 'off') return null
  return (
    <Section
      title="Monitoring during this test"
      icon={Eye}
      tone="teal"
      description="Alerts are signals for review, not proof. A person decides whether they matter."
    >
      <div className="space-y-3 p-4">
        <p className="text-base text-text">
          Warnings shown: {data.warnings} of {data.warningLimit}.
          {data.autoSubmitted && ' The test was submitted when the warning limit was reached.'}
        </p>
        {data.events.length === 0 ? (
          <p className="text-base text-text-muted">Nothing was noted.</p>
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border">
            {data.events.map((e) => (
              <li
                key={e.id}
                className="flex flex-wrap items-baseline justify-between gap-2 px-3 py-2 text-base"
              >
                <span className="text-text">
                  {EVENT_LABEL[e.type] ?? e.type}
                  {e.questionNo !== null && (
                    <span className="text-text-muted"> Question {e.questionNo}.</span>
                  )}
                </span>
                <span className="text-sm text-text-muted">
                  {e.counted ? 'Counted as a warning. ' : ''}
                  {formatDateTime(e.at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Section>
  )
}
