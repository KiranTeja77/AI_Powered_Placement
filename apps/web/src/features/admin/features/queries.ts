import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FEATURES_QUERY_KEY } from '@/features/flags/useFeatures'
import { featureApi } from '@/lib/api/feature-api'
import type { UpdateFeatureInput } from '@/lib/api/feature-types'

const FLAGS = ['admin-features'] as const
const PRESETS = ['feature-presets'] as const
const HISTORY = ['feature-history'] as const

export function useAdminFeatures() {
  return useQuery({ queryKey: FLAGS, queryFn: featureApi.list })
}

export function useFeaturePresets() {
  return useQuery({ queryKey: PRESETS, queryFn: featureApi.presets })
}

export function useFeatureHistory() {
  return useQuery({ queryKey: HISTORY, queryFn: () => featureApi.history(30) })
}

/** Anything that changes a flag must refresh the admin lists, the history and every screen's gates. */
function useAfterChange() {
  const client = useQueryClient()
  return () => {
    void client.invalidateQueries({ queryKey: FLAGS })
    void client.invalidateQueries({ queryKey: HISTORY })
    void client.invalidateQueries({ queryKey: PRESETS })
    void client.invalidateQueries({ queryKey: [FEATURES_QUERY_KEY] })
  }
}

export function useUpdateFeature() {
  const client = useQueryClient()
  const after = useAfterChange()
  return useMutation({
    mutationFn: ({ key, body }: { key: string; body: UpdateFeatureInput }) =>
      featureApi.update(key, body),
    onSuccess: (result) => {
      client.setQueryData(FLAGS, result.features)
      after()
    },
  })
}

export function useCreatePreset() {
  const after = useAfterChange()
  return useMutation({
    mutationFn: (body: { name: string; description: string }) => featureApi.createPreset(body),
    onSuccess: after,
  })
}

export function useDeletePreset() {
  const after = useAfterChange()
  return useMutation({
    mutationFn: (id: string) => featureApi.deletePreset(id),
    onSuccess: after,
  })
}

/** What applying a preset would change. Asked only while its confirmation dialog is open. */
export function usePresetPreview(id: string | null) {
  return useQuery({
    queryKey: ['feature-preset-preview', id],
    queryFn: () => featureApi.previewPreset(id as string),
    enabled: id !== null,
    gcTime: 0,
  })
}

export function useApplyPreset() {
  const client = useQueryClient()
  const after = useAfterChange()
  return useMutation({
    mutationFn: (id: string) => featureApi.applyPreset(id),
    onSuccess: (result) => {
      client.setQueryData(FLAGS, result.features)
      after()
    },
  })
}
