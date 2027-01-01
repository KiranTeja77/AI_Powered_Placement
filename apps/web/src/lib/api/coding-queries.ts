import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { codingApi, codingAuthoringApi } from './coding-api'
import type { CodeLanguage, ProblemInput, ProblemQuery, SubmissionQuery } from './coding-types'

export function useProblems(filters: ProblemQuery) {
  return useQuery({
    queryKey: ['coding', 'problems', filters],
    queryFn: () => codingApi.problems(filters),
    placeholderData: keepPreviousData,
  })
}

export function useProblem(id: string) {
  return useQuery({
    queryKey: ['coding', 'problem', id],
    queryFn: () => codingApi.problem(id),
    enabled: Boolean(id),
    retry: false,
  })
}

export function useSubmissions(id: string) {
  return useQuery({
    queryKey: ['coding', 'submissions', id],
    queryFn: () => codingApi.submissions(id),
    enabled: Boolean(id),
  })
}

export function useCodingStats(enabled = true) {
  return useQuery({
    queryKey: ['coding', 'stats'],
    queryFn: codingApi.stats,
    enabled,
  })
}

export function useRunSamples(id: string) {
  return useMutation({
    mutationFn: (v: { language: CodeLanguage; code: string }) =>
      codingApi.run(id, v.language, v.code),
  })
}

export function useSubmitCode(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (v: { language: CodeLanguage; code: string }) =>
      codingApi.submit(id, v.language, v.code),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['coding'] })
    },
  })
}

// ---- faculty and admin ----------------------------------------------------------------------------

export function useManagedProblems(enabled = true) {
  return useQuery({
    queryKey: ['coding', 'manage'],
    queryFn: codingAuthoringApi.list,
    enabled,
    retry: false,
  })
}

export function useManagedProblem(id: string | undefined) {
  return useQuery({
    queryKey: ['coding', 'manage', id],
    queryFn: () => codingAuthoringApi.get(id ?? ''),
    enabled: Boolean(id),
    retry: false,
  })
}

export function useSaveProblem(id: string | undefined) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: ProblemInput) =>
      id ? codingAuthoringApi.update(id, body) : codingAuthoringApi.create(body),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['coding'] })
    },
  })
}

export function useDeleteProblem() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => codingAuthoringApi.remove(id),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['coding'] })
    },
  })
}

export function useAdminSubmissions(filters: SubmissionQuery) {
  return useQuery({
    queryKey: ['coding', 'admin-submissions', filters],
    queryFn: () => codingAuthoringApi.submissions(filters),
    placeholderData: keepPreviousData,
  })
}

export function useAdminSubmission(id: string | null) {
  return useQuery({
    queryKey: ['coding', 'admin-submission', id],
    queryFn: () => codingAuthoringApi.submission(id ?? ''),
    enabled: id !== null,
    retry: false,
  })
}

export function useDeleteSubmission() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => codingAuthoringApi.removeSubmission(id),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['coding'] })
    },
  })
}
