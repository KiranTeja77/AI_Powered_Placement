import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { formatDateTime, formatRelative } from '@/lib/format'

/** "2 hours ago", with the exact date and time in a tooltip. Without a value, shows `empty`. */
export function RelativeTime({ iso, empty = 'Never' }: { iso: string | null; empty?: string }) {
  if (!iso) return <span className="text-text-muted">{empty}</span>
  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <time dateTime={iso} tabIndex={0} className="cursor-default whitespace-nowrap">
            {formatRelative(iso)}
          </time>
        </TooltipTrigger>
        <TooltipContent>{formatDateTime(iso)}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
