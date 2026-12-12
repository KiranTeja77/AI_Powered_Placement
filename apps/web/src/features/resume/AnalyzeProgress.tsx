import { Check, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'

const STEPS = [
  'Reading sections',
  'Finding skills',
  'Comparing with roles',
  'Writing suggestions',
] as const

/**
 * Shows while the request is in flight. It moves along the steps while it waits and holds on the
 * last one, so it never gets ahead of the request or keeps going after it has finished. The steps
 * match the analyzer's stages; the API does not report which one it is on.
 */
export function AnalyzeProgress() {
  const [step, setStep] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 900)
    return () => clearInterval(timer)
  }, [])

  return (
    <ol
      role="status"
      aria-label="Analysis progress"
      className="space-y-1.5 rounded-md border border-border bg-surface p-3"
    >
      {STEPS.map((label, i) => {
        const done = i < step
        const current = i === step
        return (
          <li
            key={label}
            aria-current={current ? 'step' : undefined}
            className={cn(
              'flex items-center gap-2 text-base',
              done ? 'text-text-muted' : current ? 'font-medium text-text' : 'text-text-muted/70',
            )}
          >
            {done ? (
              <Check className="size-4 text-success-text" aria-hidden="true" />
            ) : current ? (
              <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" />
            ) : (
              <span className="size-4 rounded-full border border-border" aria-hidden="true" />
            )}
            {label}
            {done && <span className="sr-only"> done</span>}
          </li>
        )
      })}
    </ol>
  )
}
