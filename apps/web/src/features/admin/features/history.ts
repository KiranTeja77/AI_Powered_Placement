import type { FeatureHistoryEntry } from '@/lib/api/feature-types'

/** The sentence for one audit entry, in plain words. */
export function describe(e: FeatureHistoryEntry): string {
  switch (e.action) {
    case 'feature.toggled':
      return `turned ${e.details.to === true ? 'on' : 'off'} ${e.targetName}`
    case 'feature.roles_changed':
      return `changed who sees ${e.targetName}`
    case 'feature.preset_created':
      return `saved the preset ${e.targetName}`
    case 'feature.preset_applied':
      return `applied the preset ${e.targetName}`
    case 'feature.preset_deleted':
      return `deleted the preset ${e.targetName}`
    default:
      return `${e.action} ${e.targetName}`
  }
}
