import { initials, nameHash } from '@/lib/person'
import { cn } from '@/lib/utils'

/**
 * Six tints, one per chart token: the colour at 15% opacity behind letters in a darker mix of the
 * same colour, so the initials stay readable. Written out in full so Tailwind finds each class.
 */
const TONES = [
  'bg-chart-1/15 text-[color-mix(in_srgb,var(--chart-1)_70%,var(--text))]',
  'bg-chart-2/15 text-[color-mix(in_srgb,var(--chart-2)_70%,var(--text))]',
  'bg-chart-3/15 text-[color-mix(in_srgb,var(--chart-3)_70%,var(--text))]',
  'bg-chart-4/15 text-[color-mix(in_srgb,var(--chart-4)_70%,var(--text))]',
  'bg-chart-5/15 text-[color-mix(in_srgb,var(--chart-5)_70%,var(--text))]',
  'bg-chart-6/15 text-[color-mix(in_srgb,var(--chart-6)_70%,var(--text))]',
]

/** A 32 px circle with a person's initials. The colour comes from the name, so it never changes. */
export function InitialsAvatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-[32px] shrink-0 items-center justify-center rounded-full text-xs font-semibold',
        TONES[nameHash(name) % TONES.length],
        className,
      )}
    >
      {initials(name)}
    </span>
  )
}

/** Avatar, then the name (500) with the email under it in muted 13 px. */
export function PersonCell({ name, email }: { name: string; email?: string | null }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <InitialsAvatar name={name} />
      <div className="min-w-0">
        <p className="truncate text-base font-medium text-text">{name}</p>
        {email && <p className="truncate text-sm text-text-muted">{email}</p>}
      </div>
    </div>
  )
}
