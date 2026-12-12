import { cn } from '@/lib/utils'

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

const dot: Record<StatusTone, string> = {
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  info: 'bg-primary',
  neutral: 'bg-text-muted',
}

/** A tinted pill: the subtle background, the matching -text colour (AA on that tint) and a dot. */
const tint: Record<StatusTone, string> = {
  success: 'bg-success-subtle text-success-text',
  warning: 'bg-warning-subtle text-warning-text',
  danger: 'bg-danger-subtle text-danger-text',
  info: 'bg-primary-subtle text-primary-text',
  neutral: 'bg-surface-muted text-text-muted',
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
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm px-2 py-[2px] text-xs font-medium',
        tint[tone],
        className,
      )}
    >
      <span aria-hidden="true" className={cn('size-1.5 rounded-full', dot[tone])} />
      {label}
    </span>
  )
}
