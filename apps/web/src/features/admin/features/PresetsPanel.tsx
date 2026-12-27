import { Bookmark, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState } from '@/components/ErrorState'
import { Section } from '@/components/Section'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { FeaturePreset } from '@/lib/api/feature-types'
import { ApplyPresetDialog } from './ApplyPresetDialog'
import { useDeletePreset, useFeaturePresets } from './queries'
import { SavePresetDialog } from './SavePresetDialog'

/** Named snapshots of the switches, such as "Review 1", each applied in one click after a preview. */
export function PresetsPanel() {
  const presets = useFeaturePresets()
  const remove = useDeletePreset()
  const [applying, setApplying] = useState<FeaturePreset | null>(null)

  let body
  if (presets.isLoading) {
    body = (
      <div role="status" aria-label="Loading presets" className="space-y-2 p-4">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    )
  } else if (presets.isError) {
    body = <ErrorState title="Presets could not be loaded" onRetry={() => void presets.refetch()} />
  } else if (!presets.data || presets.data.length === 0) {
    body = (
      <EmptyState
        icon={Bookmark}
        title="No presets yet"
        description="Set the switches the way you want for a review, then save that state under a name."
      />
    )
  } else {
    body = (
      <ul className="divide-y divide-border">
        {presets.data.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-2 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-base font-medium text-text">{p.name}</p>
              <p className="text-sm text-text-muted">
                {p.enabledCount} of {p.totalCount} on
                {p.description ? `, ${p.description}` : ''}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button variant="secondary" size="sm" onClick={() => setApplying(p)}>
                Apply<span className="sr-only"> {p.name}</span>
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Delete ${p.name}`}
                disabled={remove.isPending}
                onClick={() =>
                  remove.mutate(p.id, {
                    onSuccess: () => toast(`Deleted the preset ${p.name}`),
                    onError: () => toast.error('The preset could not be deleted'),
                  })
                }
              >
                <Trash2 />
              </Button>
            </div>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <>
      <Section
        title="Presets"
        icon={Bookmark}
        tone="accent"
        description="Save a state, apply it later."
        action={<SavePresetDialog />}
      >
        {body}
      </Section>
      <ApplyPresetDialog preset={applying} onClose={() => setApplying(null)} />
    </>
  )
}
