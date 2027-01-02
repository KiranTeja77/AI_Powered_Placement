import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { facultyApi, studentApi } from './assessment-api'
import type {
  AssessmentInput,
  ExemptionInput,
  QuestionInput,
  QuestionQuery,
  ReviewOutcome,
} from './assessment-types'

// ---- faculty ------------------------------------------------------------------------------------

/** The API pages at 100; the bank is read whole so the table can search and page it in the browser. */
const PAGE_SIZE = 100
const MAX_PAGES = 20

export type QuestionFilters = Omit<QuestionQuery, 'page' | 'size'>

export function useQuestionBank(filters: QuestionFilters = {}) {
  return useQuery({
    queryKey: ['questions', filters],
    queryFn: async () => {
      const first = await facultyApi.questions({ ...filters, page: 0, size: PAGE_SIZE })
      const items = [...first.items]
      for (let page = 1; page < Math.min(first.totalPages, MAX_PAGES); page++) {
        items.push(...(await facultyApi.questions({ ...filters, page, size: PAGE_SIZE })).items)
      }
      return { items, total: first.totalItems }
    },
    placeholderData: keepPreviousData,
  })
}

export function useQuestion(id: string | undefined) {
  return useQuery({
    queryKey: ['question', id],
    queryFn: () => facultyApi.question(id ?? ''),
    enabled: Boolean(id),
    retry: false,
  })
}

export function useSaveQuestion(id: string | undefined) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: QuestionInput) =>
      id ? facultyApi.updateQuestion(id, body) : facultyApi.createQuestion(body),
    onSuccess: (saved) => {
      client.setQueryData(['question', saved.id], saved)
      void client.invalidateQueries({ queryKey: ['questions'] })
    },
  })
}

export function useRetireQuestion() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => facultyApi.retireQuestion(id),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['questions'] }),
  })
}

export function useFacultyAssessments() {
  return useQuery({ queryKey: ['faculty-assessments'], queryFn: facultyApi.assessments })
}

export function useFacultyAssessment(id: string | undefined) {
  return useQuery({
    queryKey: ['faculty-assessment', id],
    queryFn: () => facultyApi.assessment(id ?? ''),
    enabled: Boolean(id),
    retry: false,
  })
}

export function useSaveAssessment(id: string | undefined) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: AssessmentInput) =>
      id ? facultyApi.updateAssessment(id, body) : facultyApi.createAssessment(body),
    onSuccess: (saved) => {
      client.setQueryData(['faculty-assessment', saved.id], saved)
      void client.invalidateQueries({ queryKey: ['faculty-assessments'] })
    },
  })
}

export function usePublishAssessment() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, publish }: { id: string; publish: boolean }) =>
      publish ? facultyApi.publish(id) : facultyApi.unpublish(id),
    onSuccess: (saved) => {
      client.setQueryData(['faculty-assessment', saved.id], saved)
      void client.invalidateQueries({ queryKey: ['faculty-assessments'] })
    },
  })
}

export function useDeleteAssessment() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => facultyApi.deleteAssessment(id),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['faculty-assessments'] }),
  })
}

export function useAssessmentAttempts(id: string) {
  return useQuery({ queryKey: ['faculty-attempts', id], queryFn: () => facultyApi.attempts(id) })
}

export function usePendingMarking(id: string) {
  return useQuery({ queryKey: ['faculty-pending', id], queryFn: () => facultyApi.pending(id) })
}

export function useMarkAnswer(assessmentId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (v: { attemptId: string; questionId: string; awarded: number }) =>
      facultyApi.mark(v.attemptId, v.questionId, v.awarded),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['faculty-pending', assessmentId] })
      void client.invalidateQueries({ queryKey: ['faculty-attempts', assessmentId] })
    },
  })
}

// ---- proctoring (faculty) -----------------------------------------------------------------------

export function useProctorAttempts(assessmentId?: string) {
  return useQuery({
    queryKey: ['proctor-attempts', assessmentId ?? 'all'],
    queryFn: () => facultyApi.proctorAttempts(assessmentId),
  })
}

export function useProctorAttempt(attemptId: string | null) {
  return useQuery({
    queryKey: ['proctor-attempt', attemptId],
    queryFn: () => facultyApi.proctorAttempt(attemptId ?? ''),
    enabled: Boolean(attemptId),
    retry: false,
  })
}

export function useReviewAttempt(attemptId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (v: { outcome: ReviewOutcome; note: string }) =>
      facultyApi.review(attemptId, v.outcome, v.note),
    onSuccess: (detail) => {
      client.setQueryData(['proctor-attempt', attemptId], detail)
      void client.invalidateQueries({ queryKey: ['proctor-attempts'] })
    },
  })
}

export function useExemptions(assessmentId: string | undefined) {
  return useQuery({
    queryKey: ['exemptions', assessmentId],
    queryFn: () => facultyApi.exemptions(assessmentId ?? ''),
    enabled: Boolean(assessmentId),
  })
}

export function useGrantExemption(assessmentId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: ExemptionInput) => facultyApi.exempt(assessmentId, body),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['exemptions', assessmentId] })
      void client.invalidateQueries({ queryKey: ['proctor-attempts'] })
    },
  })
}

export function useRemoveExemption(assessmentId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (studentId: string) => facultyApi.removeExemption(assessmentId, studentId),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['exemptions', assessmentId] })
      void client.invalidateQueries({ queryKey: ['proctor-attempts'] })
    },
  })
}

// ---- student ------------------------------------------------------------------------------------

export function useAssessments() {
  return useQuery({ queryKey: ['assessments'], queryFn: studentApi.assessments })
}

export function useAssessment(id: string) {
  return useQuery({
    queryKey: ['assessment', id],
    queryFn: () => studentApi.assessment(id),
    retry: false,
  })
}

/** The monitoring events of the student's own finished attempt. Quiet when proctoring is off. */
export function useMyEvents(attemptId: string) {
  return useQuery({
    queryKey: ['attempt-events', attemptId],
    queryFn: () => studentApi.myEvents(attemptId),
    retry: false,
  })
}

export function useAttemptResult(attemptId: string) {
  return useQuery({
    queryKey: ['attempt-result', attemptId],
    queryFn: () => studentApi.result(attemptId),
    retry: false,
  })
}

export function useTopicProgress() {
  return useQuery({ queryKey: ['topic-progress'], queryFn: studentApi.progress })
}

export function useLatestScores(limit = 5) {
  return useQuery({ queryKey: ['scores', limit], queryFn: () => studentApi.scores(limit) })
}
