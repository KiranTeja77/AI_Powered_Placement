import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { CHIP, type Tone } from './tone'

const SIZE = { sm: 'size-6 [&_svg]:size-3.5', md: 'size-8 [&_svg]:size-4' } as const

/** A small rounded square holding an icon, tinted by tone. Decorative: the label next to it names the thing. */
export function IconChip({
  icon: Icon,
  tone = 'primary',
  size = 'md',
  className,
}: {
  icon: LucideIcon
  tone?: Tone
  size?: keyof typeof SIZE
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex shrink-0 items-center justify-center rounded-md',
        SIZE[size],
        CHIP[tone],
        className,
      )}
    >
      <Icon />
    </span>
  )
}
