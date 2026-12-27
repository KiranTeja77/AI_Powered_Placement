import { ToggleRight } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { EmptyState } from '@/components/EmptyState'
import { FilterBar } from '@/components/FilterBar'
import { IconChip } from '@/components/IconChip'
import { ApiError } from '@/lib/api/errors'
import type { AdminFeature } from '@/lib/api/feature-types'
import { CascadeDialog } from './CascadeDialog'
import { enabledDescendants, groupByModule, missingDependencies } from './cascade'
import { FlagRow } from './FlagRow'
import { useUpdateFeature } from './queries'

function matches(flag: AdminFeature, query: string) {
  const q = query.trim().toLowerCase()
  return (
    q === '' ||
    [flag.name, flag.description, flag.key, flag.module].some((t) => t.toLowerCase().includes(q))
  )
}

/** Every flag grouped by module, with search and one switch each. */
export function FlagList({ features }: { features: AdminFeature[] }) {
  const [search, setSearch] = useState('')
  const [cascading, setCascading] = useState<AdminFeature | null>(null)
  const update = useUpdateFeature()

  const shown = features.filter((f) => matches(f, search))
  const groups = groupByModule(shown)
  const nameOf = new Map(features.map((f) => [f.key, f.name]))
  const affected = cascading ? enabledDescendants(features, cascading.key) : []

  const change = (flag: AdminFeature, enabled: boolean, confirmCascade = false) => {
    update.mutate(
      { key: flag.key, body: { enabled, confirmCascade } },
      {
        onSuccess: (result) => {
          setCascading(null)
          const more = result.changes.length - 1
          toast(
            `${flag.name} turned ${enabled ? 'on' : 'off'}${more > 0 ? `, and ${more} that depend on it` : ''}`,
          )
        },
        onError: (error) => {
          setCascading(null)
          toast.error(error instanceof ApiError ? error.message : 'The change could not be saved')
        },
      },
    )
  }

  const toggle = (flag: AdminFeature, enabled: boolean) => {
    if (!enabled && enabledDescendants(features, flag.key).length > 0) setCascading(flag)
    else change(flag, enabled)
  }

  return (
    <div className="rounded-md border border-border bg-surface">
      <FilterBar
        search={search}
        onSearchChange={setSearch}
        searchLabel="Search features"
        searchPlaceholder="Search features"
        onClear={() => setSearch('')}
        hasActiveFilters={search !== ''}
      />
      {groups.length === 0 ? (
        <EmptyState
          icon={ToggleRight}
          title="No features match"
          description="Try a different word, or clear the search."
        />
      ) : (
        groups.map(([module, flags]) => (
          <section key={module} aria-label={module}>
            <h2 className="flex items-center gap-2 border-b border-border bg-surface-muted px-4 py-2 text-sm font-semibold text-text">
              <IconChip icon={ToggleRight} tone="primary" size="sm" />
              {module}
              <span className="font-normal text-text-muted">
                {flags.filter((f) => f.enabled).length} of {flags.length} on
              </span>
            </h2>
            <ul className="divide-y divide-border border-b border-border last:border-b-0">
              {flags.map((flag) => (
                <FlagRow
                  key={flag.key}
                  flag={flag}
                  needs={flag.dependsOn.map((k) => nameOf.get(k) ?? k)}
                  blockedBy={missingDependencies(features, flag).map((f) => f.name)}
                  pending={update.isPending}
                  onToggle={toggle}
                />
              ))}
            </ul>
          </section>
        ))
      )}
      <CascadeDialog
        flag={cascading}
        affected={affected}
        busy={update.isPending}
        onCancel={() => setCascading(null)}
        onConfirm={() => cascading && change(cascading, false, true)}
      />
    </div>
  )
}
