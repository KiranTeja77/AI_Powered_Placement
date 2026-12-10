import { cn } from '@/lib/utils'

/** The monogram: a white "P" on a 28 px primary square. Decorative; the wordmark carries the name. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 28 28"
      aria-hidden="true"
      focusable="false"
      className={cn('shrink-0 text-primary-button-text', className)}
    >
      <rect width="28" height="28" rx="6" className="fill-primary" />
      <path
        d="M10.5 21V7.5h4.4a3.9 3.9 0 0 1 0 7.8h-4.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Logo mark and wordmark together. `hideName` keeps only the mark (collapsed sidebar). */
export function Logo({ hideName = false, className }: { hideName?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <LogoMark />
      {hideName ? (
        <span className="sr-only">PlaceWise</span>
      ) : (
        <span className="text-md font-semibold text-text">PlaceWise</span>
      )}
    </span>
  )
}
