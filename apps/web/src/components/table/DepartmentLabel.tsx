import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { departmentShortName } from '@/lib/person'

/** The short name ("CSE", "Civil") with the full name in a tooltip. */
export function DepartmentLabel({
  department,
}: {
  department: { code: string; name: string } | null
}) {
  if (!department) return <span className="text-text-muted">—</span>
  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span tabIndex={0} className="cursor-default">
            {departmentShortName(department.code)}
          </span>
        </TooltipTrigger>
        <TooltipContent>{department.name}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
