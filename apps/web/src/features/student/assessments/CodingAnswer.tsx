import { ErrorState } from '@/components/ErrorState'
import { Skeleton } from '@/components/ui/skeleton'
import { useProblem } from '@/lib/api/coding-queries'
import { CodingWorkspace } from '../practice/CodingWorkspace'
import { ProblemStatement } from '../practice/ProblemStatement'

/**
 * A coding question inside a test: the problem, the editor, Run and Submit, all in this page. Nothing
 * opens in another tab, so a proctored test never counts a tab switch for it. Copy and paste stay
 * allowed here because the editor needs them.
 */
export function CodingAnswer({ problemId, title }: { problemId: string; title?: string | null }) {
  const problem = useProblem(problemId)
  return (
    <div data-allow-clipboard className="grid gap-4 text-sm text-text">
      <p>
        Solve <span className="font-medium">{title ?? 'the problem'}</span> below. Your marks follow
        the share of its tests you pass, using your best submission made during this attempt.
      </p>
      {problem.isLoading && <Skeleton className="h-96 w-full" />}
      {problem.isError && <ErrorState onRetry={() => void problem.refetch()} />}
      {problem.data && (
        <div className="grid gap-4">
          <ProblemStatement problem={problem.data} />
          <CodingWorkspace problem={problem.data} showHistory={false} />
        </div>
      )}
    </div>
  )
}
