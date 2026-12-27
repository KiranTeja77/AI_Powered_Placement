import type { Role } from './types'

/** What the signed-in user's role may use right now. */
export interface MyFeatures {
  enabled: string[]
}

export interface AdminFeature {
  key: string
  name: string
  description: string
  module: string
  enabled: boolean
  /** Empty means every role. */
  allowedRoles: Role[]
  dependsOn: string[]
  /** Flags that depend directly on this one. */
  dependents: string[]
  updatedAt: string
}

export interface FlagChange {
  key: string
  name: string
  from: boolean
  to: boolean
}

export interface UpdateFeatureInput {
  enabled?: boolean
  allowedRoles?: Role[]
  confirmCascade?: boolean
}

export interface UpdateFeatureResult {
  changes: FlagChange[]
  features: AdminFeature[]
}

export interface FeaturePreset {
  id: string
  name: string
  description: string
  enabledCount: number
  totalCount: number
  createdAt: string
}

export interface PresetPreview {
  preset: FeaturePreset
  changes: FlagChange[]
  /** Flags the preset leaves on, kept off because a dependency is off. */
  adjusted: string[]
}

export interface ApplyPresetResult {
  preset: FeaturePreset
  changes: FlagChange[]
  features: AdminFeature[]
}

export interface FeatureHistoryEntry {
  id: string
  at: string
  actor: string
  action: string
  target: string
  targetName: string
  details: Record<string, unknown>
}
