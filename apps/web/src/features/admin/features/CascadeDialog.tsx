import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { AdminFeature } from '@/lib/api/feature-types'

/** Asks before turning a feature off when others rely on it, and names everything that goes with it. */
export function CascadeDialog({
  flag,
  affected,
  busy,
  onConfirm,
  onCancel,
}: {
  flag: AdminFeature | null
  affected: AdminFeature[]
  busy: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <Dialog open={flag !== null} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Turn off {flag?.name}?</DialogTitle>
          <DialogDescription>
            {affected.length === 1
              ? 'One other feature depends'
              : `${affected.length} other features depend`}{' '}
            on it and will be turned off too. Anyone using them loses access at once.
          </DialogDescription>
        </DialogHeader>
        <ul className="max-h-60 space-y-1 overflow-y-auto rounded-md border border-border bg-surface-muted px-3 py-2 text-base">
          {affected.map((f) => (
            <li key={f.key}>{f.name}</li>
          ))}
        </ul>
        <DialogFooter>
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="danger" disabled={busy} onClick={onConfirm}>
            Turn off {affected.length + 1} features
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
