import type { ReactNode } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { LOCKED_MESSAGE, useEditLocked } from './editLock'

/**
 * Wraps one edit control. While editing is locked it explains why on hover and focus: a disabled
 * button cannot take either, so the wrapper does, and it names the reason for screen readers.
 */
export function LockedTip({ children }: { children: ReactNode }) {
  const locked = useEditLocked()
  if (!locked) return children
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          role="group"
          aria-label={LOCKED_MESSAGE}
          tabIndex={0}
          className="inline-flex rounded-sm"
        >
          {children}
        </span>
      </TooltipTrigger>
      <TooltipContent>{LOCKED_MESSAGE}</TooltipContent>
    </Tooltip>
  )
}
