import { apiRequest } from './client'
import type {
  AdminFeature,
  ApplyPresetResult,
  FeatureHistoryEntry,
  FeaturePreset,
  MyFeatures,
  PresetPreview,
  UpdateFeatureInput,
  UpdateFeatureResult,
} from './feature-types'

export const featureApi = {
  mine: () => apiRequest<MyFeatures>('/features'),
  list: () => apiRequest<AdminFeature[]>('/admin/features'),
  update: (key: string, body: UpdateFeatureInput) =>
    apiRequest<UpdateFeatureResult>(`/admin/features/${encodeURIComponent(key)}`, {
      method: 'PATCH',
      body,
    }),
  history: (limit = 30) =>
    apiRequest<FeatureHistoryEntry[]>(`/admin/features/history?limit=${limit}`),
  presets: () => apiRequest<FeaturePreset[]>('/admin/features/presets'),
  createPreset: (body: { name: string; description: string }) =>
    apiRequest<FeaturePreset>('/admin/features/presets', { method: 'POST', body }),
  deletePreset: (id: string) =>
    apiRequest<void>(`/admin/features/presets/${id}`, { method: 'DELETE' }),
  previewPreset: (id: string) => apiRequest<PresetPreview>(`/admin/features/presets/${id}/preview`),
  applyPreset: (id: string) =>
    apiRequest<ApplyPresetResult>(`/admin/features/presets/${id}/apply`, { method: 'POST' }),
}
