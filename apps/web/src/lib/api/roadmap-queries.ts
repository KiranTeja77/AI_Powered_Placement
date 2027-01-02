import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { roadmapApi } from './roadmap-api'
import type { Roadmap, RoadmapSetup } from './roadmap-types'

const KEY = ['roadmap'] as const

export function useRoadmap(enabled = true) {
  return useQuery({ queryKey: KEY, queryFn: roadmapApi.get, enabled, retry: false })
}

/** The next tasks for the dashboard. `enabled` follows the "Recommendations" flag. */
export function useRecommendations(enabled = true) {
  return useQuery({
    queryKey: ['roadmap', 'recommendations'],
    queryFn: roadmapApi.recommendations,
    enabled,
    retry: false,
  })
}

/** Every roadmap call returns the whole plan, so the cache is replaced and the dashboard list refreshed. */
function useRoadmapMutation<V>(run: (v: V) => Promise<Roadmap>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: run,
    onSuccess: (view) => {
      client.setQueryData(KEY, view)
      void client.invalidateQueries({ queryKey: ['roadmap', 'recommendations'] })
    },
  })
}

export const useSetupRoadmap = () => useRoadmapMutation((v: RoadmapSetup) => roadmapApi.setup(v))
export const useReplan = () => useRoadmapMutation(() => roadmapApi.replan())
export const useTickTask = () =>
  useRoadmapMutation((v: { id: string; done: boolean }) => roadmapApi.tick(v.id, v.done))

export function useRoadmapNotes() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: roadmapApi.notes,
    onSuccess: (answer) => {
      client.setQueryData(KEY, answer.view)
    },
  })
}
