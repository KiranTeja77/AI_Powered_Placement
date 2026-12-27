import { PageHeader } from '@/components/PageHeader'
import { ErrorState } from '@/components/ErrorState'
import { Skeleton } from '@/components/ui/skeleton'
import { FlagList } from './FlagList'
import { HistoryPanel } from './HistoryPanel'
import { PresetsPanel } from './PresetsPanel'
import { useAdminFeatures } from './queries'

/** Switch features on and off, apply presets and see every change. Admins only. */
export default function FeaturesPage() {
  const features = useAdminFeatures()
  const total = features.data?.length ?? 0
  const on = features.data?.filter((f) => f.enabled).length ?? 0

  return (
    <>
      <PageHeader
        wide
        breadcrumbs={[{ label: 'Home', to: '/admin' }, { label: 'Features' }]}
        title="Features"
        description={
          features.data
            ? `${on} of ${total} features are on. A feature that is off cannot be reached by anyone.`
            : 'Switch features on as they become ready.'
        }
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        {features.isLoading ? (
          <div
            role="status"
            aria-label="Loading features"
            className="space-y-2 rounded-md border border-border bg-surface p-4"
          >
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : features.isError ? (
          <div className="rounded-md border border-border bg-surface">
            <ErrorState
              title="The features could not be loaded"
              onRetry={() => void features.refetch()}
            />
          </div>
        ) : (
          <FlagList features={features.data ?? []} />
        )}
        <div className="space-y-6 [&>*]:min-w-0">
          <PresetsPanel />
          <HistoryPanel />
        </div>
      </div>
    </>
  )
}
