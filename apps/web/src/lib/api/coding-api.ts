import { apiRequest } from './client'
import type {
  AdminProblemDetail,
  AdminSubmissionDetail,
  AdminSubmissionPage,
  SubmissionQuery,
  AdminProblemRow,
  CodeLanguage,
  CodingStats,
  ProblemDetail,
  ProblemInput,
  ProblemList,
  ProblemQuery,
  RunResponse,
  SubmissionDetail,
  SubmissionRow,
  SubmitResponse,
} from './coding-types'

function query(params: Record<string, string | undefined>): string {
  const out = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value) out.set(key, value)
  }
  const text = out.toString()
  return text ? `?${text}` : ''
}

export const codingApi = {
  problems: (q: ProblemQuery) =>
    apiRequest<ProblemList>(`/student/coding/problems${query({ ...q })}`),
  problem: (id: string) => apiRequest<ProblemDetail>(`/student/coding/problems/${id}`),
  run: (id: string, language: CodeLanguage, code: string) =>
    apiRequest<RunResponse>(`/student/coding/problems/${id}/run`, {
      method: 'POST',
      body: { language, code },
    }),
  submit: (id: string, language: CodeLanguage, code: string) =>
    apiRequest<SubmitResponse>(`/student/coding/problems/${id}/submit`, {
      method: 'POST',
      body: { language, code },
    }),
  submissions: (id: string) =>
    apiRequest<SubmissionRow[]>(`/student/coding/problems/${id}/submissions`),
  submission: (id: string) => apiRequest<SubmissionDetail>(`/student/coding/submissions/${id}`),
  stats: () => apiRequest<CodingStats>('/student/coding/stats'),
}

export const codingAuthoringApi = {
  list: () => apiRequest<AdminProblemRow[]>('/coding/manage/problems'),
  get: (id: string) => apiRequest<AdminProblemDetail>(`/coding/manage/problems/${id}`),
  create: (body: ProblemInput) =>
    apiRequest<AdminProblemDetail>('/coding/manage/problems', { method: 'POST', body }),
  update: (id: string, body: ProblemInput) =>
    apiRequest<AdminProblemDetail>(`/coding/manage/problems/${id}`, { method: 'PUT', body }),
  remove: (id: string) => apiRequest<void>(`/coding/manage/problems/${id}`, { method: 'DELETE' }),

  submissions: (q: SubmissionQuery) =>
    apiRequest<AdminSubmissionPage>(`/admin/coding/submissions${query({ ...q, size: '100' })}`),
  submission: (id: string) => apiRequest<AdminSubmissionDetail>(`/admin/coding/submissions/${id}`),
  removeSubmission: (id: string) =>
    apiRequest<void>(`/admin/coding/submissions/${id}`, { method: 'DELETE' }),
}
