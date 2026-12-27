import type { AdminFeature } from '@/lib/api/feature-types'

/** Flags that are on and rely, directly or through others, on the given flag. */
export function enabledDescendants(features: AdminFeature[], key: string): AdminFeature[] {
  const found = new Set<string>()
  let changed = true
  while (changed) {
    changed = false
    for (const f of features) {
      if (!f.enabled || found.has(f.key)) continue
      if (f.dependsOn.includes(key) || f.dependsOn.some((d) => found.has(d))) {
        found.add(f.key)
        changed = true
      }
    }
  }
  return features.filter((f) => found.has(f.key))
}

/** The dependencies of a flag that are off, which stop it being turned on. */
export function missingDependencies(features: AdminFeature[], flag: AdminFeature): AdminFeature[] {
  return flag.dependsOn
    .map((key) => features.find((f) => f.key === key))
    .filter((f): f is AdminFeature => f !== undefined && !f.enabled)
}

/** Groups flags by module, keeping the order the API sent them in. */
export function groupByModule(features: AdminFeature[]): [string, AdminFeature[]][] {
  const groups = new Map<string, AdminFeature[]>()
  for (const f of features) {
    const list = groups.get(f.module) ?? []
    list.push(f)
    groups.set(f.module, list)
  }
  return [...groups.entries()]
}
