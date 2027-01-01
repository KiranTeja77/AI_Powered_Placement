import { useState } from 'react'
import { toast } from 'sonner'
import { ErrorState } from '@/components/ErrorState'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { useAdminSubmission, useDeleteSubmission } from '@/lib/api/coding-queries'
import type { AdminSubmissionRow } from '@/lib/api/coding-types'
import { describeError } from '@/lib/api/errors'
import { formatDateTime } from '@/lib/format'
import { LANGUAGES, VERDICT } from '@/features/student/practice/labels'

/** The code of one submission. Only an admin can open it here; the student sees their own. */
export function CodeDialog({ id, onClose }: { id: string | null; onClose: () => void }) {
  const detail = useAdminSubmission(id)
  const d = detail.data
  return (
    <Dialog open={id !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{d ? d.problemTitle : 'Submission'}</DialogTitle>
          <DialogDescription>
            {d
              ? `${d.studentName}${d.rollNo ? `, ${d.rollNo}` : ''}, ${formatDateTime(d.createdAt)}`
              : 'Loading the submitted code'}
          </DialogDescription>
        </DialogHeader>
        {detail.isLoading ? (
          <Skeleton className="h-48 w-full" />
        ) : detail.isError || !d ? (
          <ErrorState
            message="The code could not be loaded."
            onRetry={() => void detail.refetch()}
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3 text-sm text-text">
              <StatusBadge tone={VERDICT[d.verdict].tone} label={VERDICT[d.verdict].label} />
              <span>{LANGUAGES.find((l) => l.value === d.language)?.label}</span>
              <span className="text-text-muted tabular-nums">
                {d.passed} of {d.total} tests
              </span>
            </div>
            <pre
              tabIndex={0}
              aria-label="Submitted code"
              className="max-h-96 overflow-auto rounded-md border border-border bg-surface-muted p-3 font-mono text-sm text-text"
            >
              {d.code}
            </pre>
          </>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">Close</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Asks before deleting one submission for good. */
export function DeleteSubmissionDialog({
  row,
  onClose,
}: {
  row: AdminSubmissionRow | null
  onClose: () => void
}) {
  const remove = useDeleteSubmission()
  const [error, setError] = useState<string | null>(null)
  const confirm = async () => {
    if (!row) return
    setError(null)
    try {
      await remove.mutateAsync(row.id)
      toast('Submission deleted')
      onClose()
    } catch (e) {
      setError(describeError(e))
    }
  }
  return (
    <Dialog
      open={row !== null}
      onOpenChange={(open) => {
        if (!open) {
          setError(null)
          onClose()
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete this submission?</DialogTitle>
          <DialogDescription>
            {row
              ? `The code ${row.studentName} sent for ${row.problemTitle} is deleted for good. If it was their only accepted submission, the problem no longer counts as solved for them.`
              : ''}
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-sm text-danger-text">
            {error}
          </p>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">Cancel</Button>
          </DialogClose>
          <Button variant="danger" disabled={remove.isPending} onClick={() => void confirm()}>
            {remove.isPending ? 'Deleting' : 'Delete submission'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
