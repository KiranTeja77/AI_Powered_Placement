import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface EmptyStateProps {
  icon: LucideIcon
  /** Short, e.g. "No assessments yet". */
  title: string
  /** One plain sentence on what will appear here. */
  description: string
  /** Only pass an action when the user can act now. */
  action?: ReactNode
  className?: string
}

export function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center gap-1 px-4 py-10 text-center', className)}>
      <span
        aria-hidden="true"
        className="mb-2 flex size-[40px] items-center justify-center rounded-full bg-primary-subtle text-primary"
      >
        <Icon className="size-5" />
      </span>
      <p className="text-base font-semibold text-text">{title}</p>
      <p className="max-w-[360px] text-sm text-text-muted">{description}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}
