import { Link2 } from 'lucide-react'
import { Switch } from '@/components/ui/switch'
import { ROLE_LABEL } from '@/features/auth/roles'
import type { AdminFeature } from '@/lib/api/feature-types'

interface FlagRowProps {
  flag: AdminFeature
  /** Names of everything this feature needs. */
  needs: string[]
  /** Names of the dependencies that are off; the switch is locked until they are on. */
  blockedBy: string[]
  pending: boolean
  onToggle: (flag: AdminFeature, enabled: boolean) => void
}

/** One feature: its name and description, who sees it, what it needs, and its switch. */
export function FlagRow({ flag, needs, blockedBy, pending, onToggle }: FlagRowProps) {
  const locked = !flag.enabled && blockedBy.length > 0
  const roles =
    flag.allowedRoles.length === 0
      ? 'All roles'
      : flag.allowedRoles.map((r) => ROLE_LABEL[r]).join(', ')
  return (
    <li className="flex items-start justify-between gap-4 px-4 py-3">
      <div className="min-w-0">
        <p className="text-base font-medium text-text">{flag.name}</p>
        <p className="text-sm text-text-muted">{flag.description}</p>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-text-muted">
          <span>For: {roles}</span>
          {needs.length > 0 && (
            <span className="inline-flex items-center gap-1">
              <Link2 className="size-3" aria-hidden="true" />
              Needs {needs.join(', ')}
            </span>
          )}
        </p>
        {locked && (
          <p className="mt-1 text-xs text-warning-text">Turn on {blockedBy.join(', ')} first.</p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2 pt-0.5">
        <span className="w-6 text-right text-sm text-text-muted" aria-hidden="true">
          {flag.enabled ? 'On' : 'Off'}
        </span>
        <Switch
          checked={flag.enabled}
          disabled={pending || locked}
          aria-label={`${flag.name}: ${flag.enabled ? 'on' : 'off'}`}
          onCheckedChange={(checked) => onToggle(flag, checked)}
        />
      </div>
    </li>
  )
}
