import { cn } from '@/lib/utils'

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

const dot: Record<StatusTone, string> = {
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  info: 'bg-primary',
  neutral: 'bg-text-muted',
}

/** A soft tint of the status colour (10%). The label stays in the text colour for contrast. */
const tint: Record<StatusTone, string> = {
  success: 'bg-success/10',
  warning: 'bg-warning/10',
  danger: 'bg-danger/10',
  info: 'bg-primary/10',
  neutral: 'bg-text-muted/10',
}

interface StatusBadgeProps {
  tone: StatusTone
  /** Sentence-case label. Status is never conveyed by colour alone. */
  label: string
  className?: string
}

export function StatusBadge({ tone, label, className }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm px-2 py-[2px] text-xs font-medium text-text',
        tint[tone],
        className,
      )}
    >
      <span aria-hidden="true" className={cn('size-1.5 rounded-full', dot[tone])} />
      {label}
    </span>
  )
}
