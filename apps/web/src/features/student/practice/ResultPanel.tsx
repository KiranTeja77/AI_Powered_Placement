import { CheckCircle2, FlaskConical, XCircle } from 'lucide-react'
import { EmptyState } from '@/components/EmptyState'
import { Section } from '@/components/Section'
import { StatusBadge } from '@/components/StatusBadge'
import type { RunResponse, SubmitResponse } from '@/lib/api/coding-types'
import { VERDICT } from './labels'

export type Outcome = { kind: 'run'; data: RunResponse } | { kind: 'submit'; data: SubmitResponse }

function Summary({ outcome }: { outcome: Outcome }) {
  const { verdict, passed, total } = outcome.data
  const v = VERDICT[verdict]
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
      <StatusBadge tone={v.tone} label={v.label} />
      <p className="text-sm text-text">
        {passed} of {total} {outcome.kind === 'run' ? 'sample' : ''} tests passed
      </p>
      {outcome.kind === 'submit' && outcome.data.runtimeMs !== null && (
        <p className="text-sm text-text-muted">Slowest test {outcome.data.runtimeMs} ms</p>
      )}
    </div>
  )
}

/** Sample runs show input and output; a submission shows only pass or fail, never a hidden test's data. */
export function ResultPanel({ outcome }: { outcome: Outcome | null }) {
  return (
    <Section title="Result" icon={FlaskConical} tone="teal">
      {!outcome ? (
        <EmptyState
          icon={FlaskConical}
          title="Nothing run yet"
          description="Run checks your code on the sample tests. Submit checks it against the hidden tests too."
        />
      ) : (
        <div aria-live="polite">
          <Summary outcome={outcome} />
          <ul className="divide-y divide-border">
            {outcome.kind === 'run'
              ? outcome.data.results.map((r) => (
                  <li key={r.position} className="space-y-2 px-4 py-3">
                    <div className="flex items-center gap-2 text-sm text-text">
                      {r.verdict === 'accepted' ? (
                        <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
                      ) : (
                        <XCircle className="size-4 text-danger" aria-hidden="true" />
                      )}
                      <span className="font-medium">{r.label}</span>
                      <span className="text-text-muted">{VERDICT[r.verdict].label}</span>
                      <span className="ml-auto text-text-muted tabular-nums">{r.timeMs} ms</span>
                    </div>
                    {r.verdict !== 'accepted' && (
                      <div className="grid gap-2 sm:grid-cols-2">
                        <div>
                          <p className="text-xs text-text-muted">Expected</p>
                          <pre className="overflow-x-auto font-mono text-sm text-text">
                            {r.expectedOutput}
                          </pre>
                        </div>
                        <div>
                          <p className="text-xs text-text-muted">Your output</p>
                          <pre className="overflow-x-auto font-mono text-sm text-text">
                            {r.actualOutput || '(nothing printed)'}
                          </pre>
                        </div>
                      </div>
                    )}
                  </li>
                ))
              : outcome.data.results.map((r) => (
                  <li
                    key={r.position}
                    className="flex items-center gap-2 px-4 py-2 text-sm text-text"
                  >
                    {r.verdict === 'accepted' ? (
                      <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
                    ) : (
                      <XCircle className="size-4 text-danger" aria-hidden="true" />
                    )}
                    <span className="font-medium">{r.label}</span>
                    <span className="text-text-muted">{VERDICT[r.verdict].label}</span>
                    <span className="ml-auto text-text-muted tabular-nums">{r.timeMs} ms</span>
                  </li>
                ))}
          </ul>
        </div>
      )}
    </Section>
  )
}
