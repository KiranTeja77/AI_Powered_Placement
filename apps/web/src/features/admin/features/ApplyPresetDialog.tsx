import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import type { FeaturePreset } from '@/lib/api/feature-types'
import { useApplyPreset, usePresetPreview } from './queries'

/** Shows exactly what a preset would switch before anything changes. */
export function ApplyPresetDialog({
  preset,
  onClose,
}: {
  preset: FeaturePreset | null
  onClose: () => void
}) {
  const preview = usePresetPreview(preset?.id ?? null)
  const apply = useApplyPreset()
  const changes = preview.data?.changes ?? []

  const confirm = () => {
    if (!preset) return
    apply.mutate(preset.id, {
      onSuccess: (result) => {
        toast(`Applied ${preset.name}: ${result.changes.length} changed`)
        onClose()
      },
      onError: () => toast.error('The preset could not be applied'),
    })
  }

  return (
    <Dialog open={preset !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Apply {preset?.name}?</DialogTitle>
          <DialogDescription>
            These features change now. People using a feature that goes off lose access at once.
          </DialogDescription>
        </DialogHeader>
        {preview.isLoading && (
          <div role="status" aria-label="Loading changes" className="space-y-2">
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-2/3" />
          </div>
        )}
        {preview.isError && (
          <p role="alert" className="text-base text-danger-text">
            The changes could not be loaded. Close this and try again.
          </p>
        )}
        {preview.data && changes.length === 0 && (
          <p className="text-base text-text-muted">
            Nothing changes. The features already match this preset.
          </p>
        )}
        {changes.length > 0 && (
          <ul className="max-h-64 divide-y divide-border overflow-y-auto rounded-md border border-border">
            {changes.map((c) => (
              <li
                key={c.key}
                className="flex items-center justify-between gap-3 px-3 py-2 text-base"
              >
                <span>{c.name}</span>
                <span className={c.to ? 'text-success-text' : 'text-danger-text'}>
                  {c.from ? 'On' : 'Off'} to {c.to ? 'on' : 'off'}
                </span>
              </li>
            ))}
          </ul>
        )}
        {preview.data && preview.data.adjusted.length > 0 && (
          <p className="text-sm text-text-muted">
            {preview.data.adjusted.length} feature
            {preview.data.adjusted.length === 1 ? ' stays' : 's stay'} off because something it
            needs is off in this preset.
          </p>
        )}
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!preview.data || changes.length === 0 || apply.isPending}
            onClick={confirm}
          >
            Apply preset
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
