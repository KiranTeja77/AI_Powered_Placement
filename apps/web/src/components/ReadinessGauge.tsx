import { cn } from '@/lib/utils'

import { bandFor, type Band } from '@/lib/band'

const STROKE: Record<Band, string> = {
  danger: 'stroke-danger',
  warning: 'stroke-accent',
  success: 'stroke-success',
}
const TEXT: Record<Band, string> = {
  danger: 'text-danger',
  warning: 'text-accent-text',
  success: 'text-success-text',
}
const BAND_LABEL: Record<Band, string> = {
  danger: 'Early stage',
  warning: 'Getting there',
  success: 'Ready',
}

const SIZES = { sm: 44, md: 72, lg: 104 } as const

interface ReadinessGaugeProps {
  /** 0 to 100. */
  value: number
  size?: keyof typeof SIZES
  /** What the score is for, used in the accessible name, e.g. "Backend Developer readiness". */
  label: string
  className?: string
}

/** A ring from 0 to 100 with the number inside, coloured by band. The band is also in the name. */
export function ReadinessGauge({ value, size = 'md', label, className }: ReadinessGaugeProps) {
  const px = SIZES[size]
  const stroke = size === 'sm' ? 4 : size === 'md' ? 6 : 8
  const radius = (px - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const clamped = Math.max(0, Math.min(100, value))
  const band = bandFor(clamped)
  const text = size === 'sm' ? 'text-sm' : size === 'md' ? 'text-[20px]' : 'text-[24px]'

  return (
    <div
      role="img"
      aria-label={`${label}: ${Math.round(clamped)} out of 100, ${BAND_LABEL[band].toLowerCase()}`}
      className={cn('relative inline-flex shrink-0 items-center justify-center', className)}
      style={{ width: px, height: px }}
    >
      <svg width={px} height={px} viewBox={`0 0 ${px} ${px}`} className="-rotate-90" aria-hidden>
        <circle
          cx={px / 2}
          cy={px / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          className="stroke-border"
        />
        <circle
          cx={px / 2}
          cy={px / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped / 100)}
          className={STROKE[band]}
        />
      </svg>
      <span
        aria-hidden
        className={cn('absolute font-semibold tabular-nums', text, TEXT[band])}
        style={{ lineHeight: 1 }}
      >
        {Math.round(clamped)}
      </span>
    </div>
  )
}
