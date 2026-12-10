import { Skeleton } from '@/components/ui/skeleton'

interface StatCardProps {
  label: string
  /** Leave undefined or null when there is no data: an em dash is shown, never a made-up zero. */
  value?: string | number | null
  /** One small line under the value: a helper or a trend such as "3 more than last week". */
  hint?: string
  loading?: boolean
}

/** A label, one number and an optional helper line. Every card has the same height. */
export function StatCard({ label, value, hint, loading }: StatCardProps) {
  const empty = value === undefined || value === null || value === ''
  return (
    <div className="flex min-h-[104px] flex-col rounded-md border border-border bg-surface p-4">
      <p className="text-sm text-text-muted">{label}</p>
      {loading ? (
        <Skeleton className="mt-2 h-6 w-16" />
      ) : (
        <p
          className={
            empty
              ? 'mt-1 text-xl font-semibold text-text-muted tabular-nums'
              : 'mt-1 text-xl font-semibold text-text tabular-nums'
          }
          aria-label={empty ? `${label}: no data` : undefined}
        >
          {empty ? '—' : value}
        </p>
      )}
      {hint && <p className="mt-auto pt-1 text-xs text-text-muted">{hint}</p>}
    </div>
  )
}
