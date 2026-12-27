import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useAuth } from '@/features/auth/auth-context'
import { featureApi } from '@/lib/api/feature-api'

export const FEATURES_QUERY_KEY = 'features'

export interface FeatureState {
  /** False until the first answer arrives. Nothing is treated as on before that. */
  ready: boolean
  isError: boolean
  has: (key: string | undefined) => boolean
}

/**
 * The features switched on for the signed-in user's role. Loaded after sign-in, refreshed when the
 * window regains focus and every minute, and invalidated at once when an admin changes a flag.
 */
export function useFeatureState(): FeatureState {
  const { user } = useAuth()
  const query = useQuery({
    queryKey: [FEATURES_QUERY_KEY, user?.id],
    queryFn: featureApi.mine,
    enabled: Boolean(user),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
  })
  const enabled = query.data?.enabled
  return useMemo(() => {
    const on = new Set(enabled ?? [])
    return {
      ready: query.isSuccess,
      isError: query.isError,
      // A feature with no flag is not gated.
      has: (key) => key === undefined || on.has(key),
    }
  }, [enabled, query.isSuccess, query.isError])
}

/** Whether one feature is on for the current user. False while the answer is still loading. */
export function useFeature(key: string): boolean {
  const state = useFeatureState()
  return state.ready && state.has(key)
}
