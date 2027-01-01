import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

interface Props {
  title: string | null
  busy: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** Asks before an assessment and all of its draft settings are removed for good. */
export function DeleteAssessmentDialog({ title, busy, onConfirm, onCancel }: Props) {
  return (
    <Dialog open={title !== null} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete this assessment</DialogTitle>
          <DialogDescription>
            {title} will be removed. This cannot be undone. An assessment that students have started
            cannot be deleted.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" onClick={onCancel}>
            Keep it
          </Button>
          <Button variant="danger" disabled={busy} onClick={onConfirm}>
            {busy ? 'Deleting' : 'Delete assessment'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
