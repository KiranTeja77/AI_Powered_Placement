import { RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ApiError, describeError } from '@/lib/api/errors'
import type { AnalysisDetail } from '@/lib/api/resume-types'
import { useAnalyze } from './queries'

const UNAVAILABLE = 'Resume analysis is temporarily unavailable. Try again in a moment.'

/**
 * Shown when the analyzer has been upgraded since this analysis was made. The old analysis stays
 * in the history; re-running makes a new one from the same text and target roles.
 */
export function OutdatedNotice({ detail }: { detail: AnalysisDetail }) {
  const analyze = useAnalyze()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)

  const rerun = async () => {
    setError(null)
    try {
      const created = await analyze.mutateAsync({
        text: detail.text,
        targetRoles: detail.targetRoles.map((role) => role.slug),
        fileId: detail.sourceFile?.id,
      })
      toast('Analysis re-run. The earlier one is still in your history.')
      navigate(`/s/resume/${created.id}`)
    } catch (e) {
      setError(e instanceof ApiError && e.status === 503 ? UNAVAILABLE : describeError(e))
    }
  }

  return (
    <div
      role="status"
      className="flex flex-col gap-3 rounded-md border border-warning/30 bg-warning-subtle p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0">
        <p className="text-base font-medium text-warning-text">
          This analysis was made with an older version of the analyzer. Re-run it to edit skills.
        </p>
        <p className="mt-1 text-sm text-text-muted">
          A new analysis is made from the same text and target roles. This one stays in your
          history.
        </p>
        {error && (
          <p role="alert" className="mt-2 text-sm text-danger-text">
            {error}
          </p>
        )}
      </div>
      <Button variant="secondary" onClick={() => void rerun()} disabled={analyze.isPending}>
        <RefreshCw aria-hidden="true" /> {analyze.isPending ? 'Re-running…' : 'Re-run analysis'}
      </Button>
    </div>
  )
}
