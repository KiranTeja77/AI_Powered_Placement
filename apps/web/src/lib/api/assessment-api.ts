import { apiRequest } from './client'
import type {
  Assessment,
  AssessmentDetail,
  AssessmentInput,
  AttemptResult,
  AttemptRow,
  AttemptView,
  EventResult,
  Exemption,
  ExemptionInput,
  Heartbeat,
  MyEvents,
  ProctorAttemptDetail,
  ProctorAttemptRow,
  ReviewOutcome,
  StartBody,
  FacultyAssessmentDetail,
  FacultyAssessmentRow,
  PendingAnswer,
  QuestionDetail,
  QuestionInput,
  QuestionPage,
  QuestionQuery,
  ScoreSummary,
  SubmitResult,
  TopicProgress,
} from './assessment-types'

function query(params: Record<string, string | number | undefined>): string {
  const out = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') out.set(key, String(value))
  }
  const text = out.toString()
  return text ? `?${text}` : ''
}

export const facultyApi = {
  questions: (q: QuestionQuery) => apiRequest<QuestionPage>(`/faculty/questions${query({ ...q })}`),
  question: (id: string) => apiRequest<QuestionDetail>(`/faculty/questions/${id}`),
  createQuestion: (body: QuestionInput) =>
    apiRequest<QuestionDetail>('/faculty/questions', { method: 'POST', body }),
  updateQuestion: (id: string, body: QuestionInput) =>
    apiRequest<QuestionDetail>(`/faculty/questions/${id}`, { method: 'PUT', body }),
  retireQuestion: (id: string) =>
    apiRequest<QuestionDetail>(`/faculty/questions/${id}/retire`, { method: 'POST' }),
  deleteQuestion: (id: string) =>
    apiRequest<void>(`/faculty/questions/${id}`, { method: 'DELETE' }),

  assessments: () => apiRequest<FacultyAssessmentRow[]>('/faculty/assessments'),
  assessment: (id: string) => apiRequest<FacultyAssessmentDetail>(`/faculty/assessments/${id}`),
  createAssessment: (body: AssessmentInput) =>
    apiRequest<FacultyAssessmentDetail>('/faculty/assessments', { method: 'POST', body }),
  updateAssessment: (id: string, body: AssessmentInput) =>
    apiRequest<FacultyAssessmentDetail>(`/faculty/assessments/${id}`, { method: 'PUT', body }),
  publish: (id: string) =>
    apiRequest<FacultyAssessmentDetail>(`/faculty/assessments/${id}/publish`, { method: 'POST' }),
  unpublish: (id: string) =>
    apiRequest<FacultyAssessmentDetail>(`/faculty/assessments/${id}/unpublish`, {
      method: 'POST',
    }),
  deleteAssessment: (id: string) =>
    apiRequest<void>(`/faculty/assessments/${id}`, { method: 'DELETE' }),
  attempts: (id: string) => apiRequest<AttemptRow[]>(`/faculty/assessments/${id}/attempts`),
  pending: (id: string) =>
    apiRequest<PendingAnswer[]>(`/faculty/assessments/${id}/pending-marking`),
  exemptions: (assessmentId: string) =>
    apiRequest<Exemption[]>(`/faculty/assessments/${assessmentId}/exemptions`),
  exempt: (assessmentId: string, body: ExemptionInput) =>
    apiRequest<Exemption>(`/faculty/assessments/${assessmentId}/exemptions`, {
      method: 'PUT',
      body,
    }),
  removeExemption: (assessmentId: string, studentId: string) =>
    apiRequest<void>(`/faculty/assessments/${assessmentId}/exemptions/${studentId}`, {
      method: 'DELETE',
    }),
  proctorAttempts: (assessmentId?: string) =>
    apiRequest<ProctorAttemptRow[]>(`/faculty/proctoring/attempts${query({ assessmentId })}`),
  proctorAttempt: (attemptId: string) =>
    apiRequest<ProctorAttemptDetail>(`/faculty/proctoring/attempts/${attemptId}`),
  review: (attemptId: string, outcome: ReviewOutcome, note: string) =>
    apiRequest<ProctorAttemptDetail>(`/faculty/proctoring/attempts/${attemptId}/review`, {
      method: 'PUT',
      body: { outcome, note },
    }),
  mark: (attemptId: string, questionId: string, awarded: number) =>
    apiRequest<void>(`/faculty/attempts/${attemptId}/answers/${questionId}/marks`, {
      method: 'PUT',
      body: { awarded },
    }),
}

export const studentApi = {
  assessments: () => apiRequest<Assessment[]>('/student/assessments'),
  assessment: (id: string) => apiRequest<AssessmentDetail>(`/student/assessments/${id}`),
  start: (id: string, body?: StartBody) =>
    apiRequest<AttemptView>(`/student/assessments/${id}/attempts`, { method: 'POST', body }),
  attempt: (attemptId: string) => apiRequest<AttemptView>(`/student/attempts/${attemptId}`),
  saveAnswer: (
    attemptId: string,
    questionId: string,
    values: string[],
    flagged: boolean,
    sessionId?: string,
  ) =>
    apiRequest<void>(`/student/attempts/${attemptId}/answers/${questionId}`, {
      method: 'PUT',
      body: { values, flagged },
      headers: sessionId ? { 'X-Session-Id': sessionId } : undefined,
    }),
  /** Makes this browser tab the one that holds the attempt; a tab that held it is paused. */
  claimSession: (attemptId: string, sessionId: string) =>
    apiRequest<Heartbeat>(`/student/attempts/${attemptId}/session`, {
      method: 'PUT',
      body: { sessionId },
    }),
  heartbeat: (attemptId: string, sessionId: string) =>
    apiRequest<Heartbeat>(`/student/attempts/${attemptId}/heartbeat`, {
      method: 'POST',
      body: { sessionId },
    }),
  /** Only a type and a question number leave the browser. */
  sendEvent: (attemptId: string, sessionId: string, type: string, questionNo: number) =>
    apiRequest<EventResult>(`/student/attempts/${attemptId}/events`, {
      method: 'POST',
      body: { type, questionNo },
      headers: { 'X-Session-Id': sessionId },
    }),
  myEvents: (attemptId: string) => apiRequest<MyEvents>(`/student/attempts/${attemptId}/events`),
  submit: (attemptId: string) =>
    apiRequest<SubmitResult>(`/student/attempts/${attemptId}/submit`, { method: 'POST' }),
  result: (attemptId: string) => apiRequest<AttemptResult>(`/student/attempts/${attemptId}/result`),
  progress: () => apiRequest<TopicProgress[]>('/student/progress/topics'),
  scores: (limit: number) => apiRequest<ScoreSummary[]>(`/student/scores?limit=${limit}`),
}
