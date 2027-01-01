import { Code } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { useParams } from 'react-router'
import { toast } from 'sonner'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState } from '@/components/ErrorState'
import { PageHeader } from '@/components/PageHeader'
import { SelectField } from '@/components/SelectField'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { codingApi } from '@/lib/api/coding-api'
import { useProblem, useRunSamples, useSubmitCode } from '@/lib/api/coding-queries'
import type { CodeLanguage } from '@/lib/api/coding-types'
import { describeError, isMissing } from '@/lib/api/errors'
import { ProblemStatement } from './ProblemStatement'
import { ResultPanel, type Outcome } from './ResultPanel'
import { SubmissionHistory } from './SubmissionHistory'
import { LANGUAGES } from './labels'

// Monaco is large, so it loads only on this page.
const CodeEditor = lazy(() => import('./CodeEditor'))

export default function CodingPage() {
  const { id = '' } = useParams()
  const problem = useProblem(id)
  const run = useRunSamples(id)
  const submit = useSubmitCode(id)
  const [language, setLanguage] = useState<CodeLanguage>('python')
  // What the student typed in each language, so switching language never loses work.
  const [typed, setTyped] = useState<Partial<Record<CodeLanguage, string>>>({})
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const detail = problem.data
  const code = typed[language] ?? detail?.starterCode[language] ?? ''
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

  if (problem.isLoading) {
    return (
      <>
        <PageHeader
          breadcrumbs={[{ label: 'Home', to: '/s' }, { label: 'Coding practice' }]}
          title="Coding practice"
        />
        <Skeleton className="h-96 w-full" />
      </>
    )
  }
  if (problem.isError || !detail) {
    return (
      <>
        <PageHeader
          breadcrumbs={[
            { label: 'Home', to: '/s' },
            { label: 'Coding practice', to: '/s/practice' },
          ]}
          title="Coding practice"
        />
        {isMissing(problem.error) ? (
          <EmptyState
            icon={Code}
            title="Problem not found"
            description="It may have been unpublished. Pick another one from the list."
          />
        ) : (
          <ErrorState onRetry={() => void problem.refetch()} />
        )}
      </>
    )
  }

  return (
    <>
      <PageHeader
        wide
        breadcrumbs={[
          { label: 'Home', to: '/s' },
          { label: 'Coding practice', to: '/s/practice' },
          { label: detail.title },
        ]}
        title={detail.title}
        description="Run checks the sample tests. Submit checks the hidden tests as well."
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <ProblemStatement problem={detail} />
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
              Press Ctrl+M to make Tab move focus out of the editor. Your code runs with a{' '}
              {detail.timeLimitMs / 1000} second limit per test and no network.
            </p>
          </section>
          <ResultPanel outcome={outcome} />
          <SubmissionHistory problemId={id} onOpen={(s) => void loadSubmission(s)} />
        </div>
      </div>
    </>
  )
}
