import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FEATURE } from '@/features/flags/keys'
import { useFeature } from '@/features/flags/useFeatures'
import { resumeApi } from '@/lib/api/resume-api'
import type { AnalysisDetail, AnalyzeInput, SkillEditsInput } from '@/lib/api/resume-types'

export const HISTORY_PAGE_SIZE = 10

/** The role catalogue changes only when the API restarts, so it is fetched once per visit. */
export function useRoles() {
  return useQuery({ queryKey: ['roles'], queryFn: resumeApi.roles, staleTime: Infinity })
}

/** All skills, for the "add a skill" picker. Only fetched when the picker is opened. */
export function useSkillCatalogue(enabled: boolean) {
  return useQuery({
    queryKey: ['skills'],
    queryFn: resumeApi.skills,
    staleTime: Infinity,
    enabled,
  })
}

export function useAnalyses(page: number, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: ['analyses', page],
    queryFn: () => resumeApi.analyses(page, HISTORY_PAGE_SIZE),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useAnalysis(id: string) {
  return useQuery({ queryKey: ['analysis', id], queryFn: () => resumeApi.analysis(id) })
}

export function useAnalyze() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: AnalyzeInput) => resumeApi.analyze(input),
    onSuccess: (detail) => {
      client.setQueryData(['analysis', detail.id], detail)
      void client.invalidateQueries({ queryKey: ['analyses'] })
    },
  })
}

export function useUpdateSkills(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: SkillEditsInput) => resumeApi.updateSkills(id, input),
    onSuccess: (detail: AnalysisDetail) => {
      client.setQueryData(['analysis', id], detail)
      void client.invalidateQueries({ queryKey: ['analyses'] })
    },
  })
}

export function useDeleteAnalysis() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => resumeApi.deleteAnalysis(id),
    // The cached detail is dropped by the caller after it has left the page: removing it while
    // the page still observes it would flash a loading state and cancel the redirect.
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['analyses'] })
    },
  })
}

/** The roles the student has marked as interests. */
export function useCareerInterests() {
  // While the feature is off the endpoint answers 404, so it is not asked.
  const on = useFeature(FEATURE.careerInterests)
  return useQuery({
    queryKey: ['career-interests'],
    queryFn: resumeApi.careerInterests,
    enabled: on,
  })
}

/** Saves the whole list of interests; the screen updates from the saved answer. */
export function useSaveCareerInterests() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (roleSlugs: string[]) => resumeApi.saveCareerInterests(roleSlugs),
    onSuccess: (saved) => client.setQueryData(['career-interests'], saved),
  })
}

/** The saved job description matches of one analysis, newest first. */
export function useJdMatches(analysisId: string) {
  return useQuery({
    queryKey: ['jd-matches', analysisId],
    queryFn: () => resumeApi.jdMatches(analysisId),
  })
}

export function useJdMatch(analysisId: string, matchId: string | null) {
  return useQuery({
    queryKey: ['jd-match', analysisId, matchId],
    queryFn: () => resumeApi.jdMatch(analysisId, matchId as string),
    enabled: matchId !== null,
  })
}

export function useCreateJdMatch(analysisId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (text: string) => resumeApi.createJdMatch(analysisId, text),
    onSuccess: (detail) => {
      client.setQueryData(['jd-match', analysisId, detail.id], detail)
      void client.invalidateQueries({ queryKey: ['jd-matches', analysisId] })
    },
  })
}

export function useDeleteJdMatch(analysisId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (matchId: string) => resumeApi.deleteJdMatch(analysisId, matchId),
    onSuccess: () => client.invalidateQueries({ queryKey: ['jd-matches', analysisId] }),
  })
}

/** The saved AI career advice of an analysis. It never asks the model: only the button does. */
export function useRoleAdvice(analysisId: string) {
  const on = useFeature(FEATURE.resumeAiAdvice)
  return useQuery({
    queryKey: ['role-advice', analysisId],
    queryFn: () => resumeApi.roleAdvice(analysisId),
    retry: false,
    enabled: on,
  })
}

export function useGenerateRoleAdvice(analysisId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (refresh: boolean) => resumeApi.generateRoleAdvice(analysisId, refresh),
    onSuccess: (view) => client.setQueryData(['role-advice', analysisId], view),
  })
}
