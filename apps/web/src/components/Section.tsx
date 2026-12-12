import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { IconChip } from './IconChip'
import type { Tone } from './tone'

/** A heading with a bordered body. The shared shape of every list-like block on the student pages. */
export function Section({
  title,
  icon,
  tone = 'primary',
  description,
  action,
  children,
  className,
  bodyClassName,
}: {
  title: string
  /** A small tinted chip before the title. */
  icon?: LucideIcon
  tone?: Tone
  description?: string
  action?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section className={className}>
      <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
        <div className="flex items-center gap-2.5">
          {icon && <IconChip icon={icon} tone={tone} size="sm" />}
          <div>
            <h2 className="text-base font-semibold text-text">{title}</h2>
            {description && <p className="text-sm text-text-muted">{description}</p>}
          </div>
        </div>
        {action}
      </div>
      <div className={cn('rounded-md border border-border bg-surface', bodyClassName)}>
        {children}
      </div>
    </section>
  )
}
