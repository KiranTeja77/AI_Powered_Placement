import { useEffect, useRef } from 'react'
import { History, MessageSquare, MousePointerClick, ShieldCheck } from 'lucide-react'
import { EmptyState } from '@/components/EmptyState'
import { Section } from '@/components/Section'
import { Skeleton } from '@/components/ui/skeleton'
import type {
  ProctorAttemptDetail,
  ProctorAttemptRow,
  ProctorEvent,
} from '@/lib/api/assessment-types'
import { formatDateTime } from '@/lib/format'
import { EVENT_LABEL } from '@/features/student/assessments/proctoring/events'
import { ReviewForm } from './ReviewForm'

function Timeline({ events }: { events: ProctorEvent[] }) {
  if (events.length === 0) {
    return (
      <EmptyState
        icon={ShieldCheck}
        title="No events recorded"
        description="Events logged during this attempt appear here with the time and the question."
      />
    )
  }
  return (
    <ol className="divide-y divide-border">
      {events.map((e) => (
        <li key={e.id} className="flex flex-wrap justify-between gap-2 px-4 py-2.5 text-base">
          <span className="text-text">
            {EVENT_LABEL[e.type] ?? e.type}
            {e.questionNo !== null && (
              <span className="text-text-muted"> Question {e.questionNo}.</span>
            )}
            {!e.counted && <span className="text-text-muted"> Not counted.</span>}
          </span>
          <span className="text-text-muted tabular-nums">{formatDateTime(e.at)}</span>
        </li>
      ))}
    </ol>
  )
}

function Counts({ counts }: { counts: Record<string, number> }) {
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1])
  return (
    <div className="space-y-2 p-4">
      {entries.length === 0 ? (
        <p className="text-base text-text-muted">No flagged events.</p>
      ) : (
        <dl className="grid gap-x-4 gap-y-1 text-base sm:grid-cols-2">
          {entries.map(([type, n]) => (
            <div key={type} className="flex justify-between gap-2">
              <dt className="text-text-muted">{EVENT_LABEL[type] ?? type}</dt>
              <dd className="font-medium tabular-nums text-text">{n}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="text-sm text-text-muted">
        Consent, returning to the test and entering full screen are in the timeline but not counted.
      </p>
    </div>
  )
}

interface ReviewPanelProps {
  row: ProctorAttemptRow | null
  detail: ProctorAttemptDetail | null
  loading?: boolean
}

/** The selected attempt: what was counted, the timeline of events and the review form. */
export function ReviewPanel({ row, detail, loading }: ReviewPanelProps) {
  const panel = useRef<HTMLDivElement>(null)
  // The panel sits under the table, so bring it into view when an attempt is chosen.
  const chosen = row?.id
  useEffect(() => {
    if (chosen) panel.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
  }, [chosen])
  if (!row) {
    return (
      <div className="max-w-3xl rounded-md border border-border bg-surface">
        <EmptyState
          icon={MousePointerClick}
          title="Select an attempt"
          description="Choose an attempt from the list to see its events and record your review."
        />
      </div>
    )
  }
  return (
    <div
      ref={panel}
      className="max-w-3xl space-y-4"
      aria-label={`Review of ${row.studentName}`}
      role="region"
    >
      <div>
        <h2 className="text-base font-semibold text-text">{row.studentName}</h2>
        <p className="text-sm text-text-muted">
          <span className="font-mono">{row.rollNo}</span>, {row.assessmentTitle}
        </p>
        <p className="text-sm text-text-muted">
          Warnings {row.warnings} of {row.warningLimit}.
          {detail?.autoReason === 'warnings' && ' Submitted when the warning limit was reached.'}
          {detail?.autoReason === 'time' && ' Submitted when the time ran out.'}
          {row.exempt && ' This student has an exemption for this test.'}
        </p>
      </div>
      {loading || !detail ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <>
          <Section title="Counts by type" icon={ShieldCheck} tone="violet">
            <Counts counts={detail.countsByType} />
          </Section>
          <Section title="Event timeline" icon={History} tone="teal">
            <Timeline events={detail.events} />
          </Section>
          <Section title="Your review" icon={MessageSquare} tone="primary">
            <ReviewForm
              key={row.id}
              attemptId={row.id}
              outcome={detail.attempt.outcome}
              note={detail.note}
            />
          </Section>
        </>
      )}
    </div>
  )
}
