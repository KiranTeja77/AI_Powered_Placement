import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/**
 * Sizes are in pixels on purpose: the root font size is 14 px, so rem-based utilities come out
 * smaller than the design numbers. The header stays visible under the 56 px top bar.
 */
export function Table({ className, ...props }: ComponentProps<'table'>) {
  return (
    <div className="relative w-full overflow-x-clip">
      <table
        className={cn('w-full caption-bottom border-collapse text-base', className)}
        {...props}
      />
    </div>
  )
}

export function TableHeader({ className, ...props }: ComponentProps<'thead'>) {
  return <thead className={cn('sticky top-[56px] z-10 bg-surface-muted', className)} {...props} />
}

export function TableBody({ className, ...props }: ComponentProps<'tbody'>) {
  return <tbody className={className} {...props} />
}

/** 44 px, or 52 px for rows with a second line (`data-tall`). */
export function TableRow({ className, ...props }: ComponentProps<'tr'>) {
  return (
    <tr
      className={cn(
        'h-[44px] border-b border-border last:border-b-0 hover:bg-surface-muted data-[tall=true]:h-[52px] data-[state=selected]:bg-primary-subtle',
        className,
      )}
      {...props}
    />
  )
}

export function TableHead({ className, ...props }: ComponentProps<'th'>) {
  return (
    <th
      className={cn(
        'h-[40px] border-b border-border px-4 text-left text-xs font-medium whitespace-nowrap text-text-muted data-[numeric=true]:text-right',
        className,
      )}
      {...props}
    />
  )
}

export function TableCell({ className, ...props }: ComponentProps<'td'>) {
  return (
    <td
      className={cn('px-4 py-[12px] align-middle data-[numeric=true]:text-right', className)}
      {...props}
    />
  )
}
