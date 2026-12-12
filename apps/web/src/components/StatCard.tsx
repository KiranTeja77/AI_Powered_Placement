import type { LucideIcon } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { IconChip } from './IconChip'
import type { Tone } from './tone'

interface StatCardProps {
  label: string
  /** An icon in a 32 px chip, tinted by tone: primary for readiness and users, accent for pending items, teal for activity and tests, violet for drives and companies. */
  icon: LucideIcon
  tone: Tone
  /** Leave undefined or null when there is no data: an em dash is shown, never a made-up zero. */
  value?: string | number | null
  /** One small line under the value: a helper or a trend such as "3 more than last week". */
  hint?: string
  loading?: boolean
}

/** A coloured icon chip, a label, one number and an optional helper line. Every card has the same height. */
export function StatCard({ label, icon, tone, value, hint, loading }: StatCardProps) {
  const empty = value === undefined || value === null || value === ''
  return (
    <div className="flex min-h-[104px] flex-col rounded-md border border-border bg-surface p-4">
      <div className="flex items-start gap-3">
        <IconChip icon={icon} tone={tone} />
        <p className="pt-1 text-sm text-text-muted">{label}</p>
      </div>
      {loading ? (
        <Skeleton className="mt-2 h-6 w-16" />
      ) : (
        <p
          className={
            empty
              ? 'mt-2 text-xl font-semibold text-text-muted tabular-nums'
              : 'mt-2 text-xl font-semibold text-text tabular-nums'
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
