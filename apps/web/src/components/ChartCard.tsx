import { ChartNoAxesColumn } from 'lucide-react'
import type { ReactNode } from 'react'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState } from '@/components/ErrorState'
import { Skeleton } from '@/components/ui/skeleton'
import type { LucideIcon } from 'lucide-react'
import { IconChip } from './IconChip'
import type { Tone } from './tone'

export interface LegendItem {
  label: string
  /** A chart token, e.g. `var(--chart-1)`. */
  color: string
}

interface ChartCardProps {
  title: string
  /** A small tinted chip before the title. */
  icon?: LucideIcon
  tone?: Tone
  /** One muted line under the title. */
  description?: string
  /** Top right, e.g. "Last 12 weeks". */
  period?: string
  /** Number of data points. With none, the empty state replaces the chart entirely. */
  dataCount: number
  loading?: boolean
  error?: boolean
  onRetry?: () => void
  emptyTitle?: string
  emptyDescription?: string
  /** Dots and labels under the chart, so colour is never the only cue. */
  legend?: LegendItem[]
  children: ReactNode
}

/** The one frame every chart sits in: 260 px tall on desktop, 200 px on mobile. */
export function ChartCard({
  title,
  icon,
  tone = 'primary',
  description,
  period,
  dataCount,
  loading,
  error,
  onRetry,
  emptyTitle = 'No data yet',
  emptyDescription = 'This chart appears once there are records to plot.',
  legend,
  children,
}: ChartCardProps) {
  let body: ReactNode
  if (loading)
    body = (
      <div role="status" aria-label={`Loading ${title.toLowerCase()}`}>
        <Skeleton className="h-[200px] w-full sm:h-[260px]" />
      </div>
    )
  else if (error) body = <ErrorState onRetry={onRetry} />
  else if (dataCount === 0)
    body = <EmptyState icon={ChartNoAxesColumn} title={emptyTitle} description={emptyDescription} />
  else
    body = (
      <>
        <div className="h-[200px] sm:h-[260px]">{children}</div>
        {legend && (
          <ul className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm text-text-muted">
            {legend.map((item) => (
              <li key={item.label} className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-2 rounded-full"
                  style={{ background: item.color }}
                />
                {item.label}
              </li>
            ))}
          </ul>
        )}
      </>
    )

  return (
    <section className="rounded-md border border-border bg-surface">
      <div className="flex items-start justify-between gap-3 px-4 pt-4">
        <div className="flex min-w-0 items-start gap-2.5">
          {icon && <IconChip icon={icon} tone={tone} size="sm" className="mt-0.5" />}
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-text">{title}</h2>
            {description && <p className="mt-0.5 text-sm text-text-muted">{description}</p>}
          </div>
        </div>
        {period && <p className="shrink-0 text-sm text-text-muted">{period}</p>}
      </div>
      <div className="p-4">{body}</div>
    </section>
  )
}
