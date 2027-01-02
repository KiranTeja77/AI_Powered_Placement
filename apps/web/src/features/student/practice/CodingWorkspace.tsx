import { lazy, Suspense, useState } from 'react'
import { toast } from 'sonner'
import { SelectField } from '@/components/SelectField'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { codingApi } from '@/lib/api/coding-api'
import { useRunSamples, useSubmitCode } from '@/lib/api/coding-queries'
import type { CodeLanguage, ProblemDetail } from '@/lib/api/coding-types'
import { describeError } from '@/lib/api/errors'
import { ResultPanel, type Outcome } from './ResultPanel'
import { SubmissionHistory } from './SubmissionHistory'
import { LANGUAGES, languageLabel } from './labels'

// Monaco is large, so it loads only where a problem is being solved.
const CodeEditor = lazy(() => import('./CodeEditor'))

/**
 * The solving area: language, editor, Run, Submit and the result. It is shared by the practice page
 * and the test player, so a coding question in a test never needs a second tab.
 */
export function CodingWorkspace({
  problem,
  showHistory = true,
}: {
  problem: ProblemDetail
  showHistory?: boolean
}) {
  const id = problem.id
  const run = useRunSamples(id)
  const submit = useSubmitCode(id)
  const [language, setLanguage] = useState<CodeLanguage>('python')
  // What the student typed in each language, so switching language never loses work.
  const [typed, setTyped] = useState<Partial<Record<CodeLanguage, string>>>({})
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const code = typed[language] ?? problem.starterCode[language] ?? ''
  const busy = run.isPending || submit.isPending

  const send = (kind: 'run' | 'submit') => {
    const action = kind === 'run' ? run : submit
    action.mutate(
      { language, code },
      {
        onSuccess: (data) => setOutcome({ kind, data } as Outcome),
        onError: (error) => toast.error(describeError(error)),
      },
    )
  }

  const loadSubmission = async (submissionId: string) => {
    try {
      const old = await codingApi.submission(submissionId)
      setLanguage(old.language)
      setTyped((t) => ({ ...t, [old.language]: old.code }))
    } catch (error) {
      toast.error(describeError(error))
    }
  }

  return (
    <div className="space-y-6">
      <section aria-label="Solution">
        <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
          <SelectField
            label="Language"
            value={language}
            onChange={(v) => setLanguage(v as CodeLanguage)}
            options={LANGUAGES}
            className="w-40"
          />
          <div className="flex gap-2">
            <Button variant="secondary" disabled={busy} onClick={() => send('run')}>
              {run.isPending ? 'Running' : 'Run'}
            </Button>
            <Button disabled={busy} onClick={() => send('submit')}>
              {submit.isPending ? 'Submitting' : 'Submit'}
            </Button>
          </div>
        </div>
        <div className="h-[360px] overflow-hidden rounded-md border border-border bg-surface">
          <Suspense fallback={<Skeleton className="h-full w-full" />}>
            <CodeEditor
              language={language}
              value={code}
              onChange={(v) => setTyped((t) => ({ ...t, [language]: v }))}
            />
          </Suspense>
        </div>
        <p className="mt-1.5 text-sm text-text-muted">
          Press Ctrl+M to make Tab move focus out of the editor. In {languageLabel(language)} your
          code gets {problem.timeLimitsMs[language] / 1000} seconds per test, with no network.
        </p>
      </section>
      <ResultPanel outcome={outcome} />
      {showHistory && <SubmissionHistory problemId={id} onOpen={(s) => void loadSubmission(s)} />}
    </div>
  )
}
