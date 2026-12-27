import { ToggleRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { PageLoading } from '@/app/PageLoading'
import { EmptyState } from '@/components/EmptyState'
import { NotFoundPage } from '@/features/errors/ErrorPages'
import { useFeatureState } from './useFeatures'

/** Shows its children only while the feature is on. Use for cards, buttons and links. */
export function FeatureGate({
  flag,
  children,
  fallback = null,
}: {
  flag: string
  children: ReactNode
  fallback?: ReactNode
}) {
  const features = useFeatureState()
  return features.ready && features.has(flag) ? <>{children}</> : <>{fallback}</>
}

/**
 * Wraps a whole route. While the feature is off the visitor sees the normal 404 page, exactly as if
 * the route did not exist. While the answer is loading, the page skeleton shows instead.
 */
export function FeatureRoute({ flag, children }: { flag: string; children: ReactNode }) {
  const features = useFeatureState()
  if (!features.ready) return features.isError ? <NotFoundPage /> : <PageLoading />
  return features.has(flag) ? <>{children}</> : <NotFoundPage />
}

/**
 * A designed empty state for a page whose sections are all hidden because every feature behind it is
 * off. Renders nothing while the answer loads or when at least one of the flags is on.
 */
export function NothingSwitchedOn({ flags }: { flags: readonly string[] }) {
  const features = useFeatureState()
  if (!features.ready || flags.some((flag) => features.has(flag))) return null
  return (
    <div className="rounded-md border border-border bg-surface">
      <EmptyState
        icon={ToggleRight}
        title="Nothing is switched on here yet"
        description="Your administrator switches features on as they become ready. They will appear on this page."
      />
    </div>
  )
}
