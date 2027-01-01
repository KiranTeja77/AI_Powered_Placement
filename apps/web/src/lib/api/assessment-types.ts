/** Shapes the assessment endpoints return and accept. They match the API's records one to one. */

import type { Page } from './resume-types'

export type QuestionType = 'mcq_single' | 'mcq_multi' | 'numeric' | 'short_answer' | 'coding'
export type Difficulty = 'easy' | 'medium' | 'hard'
export type ReviewStatus = 'draft' | 'in_review' | 'approved' | 'retired'
export type Track = 'technical' | 'aptitude' | 'non_technical'

export interface QuestionRow {
  id: string
  text: string
  topic: string
  department: string
  difficulty: Difficulty
  type: QuestionType
  marks: number
  status: ReviewStatus
  source: 'seed' | 'faculty'
  editable: boolean
  usedIn: number
  problemId?: string | null
}

export interface QuestionOption {
  text: string
  correct: boolean
}

export interface TestCase {
  input: string
  expected: string
}

export interface QuestionDetail {
  id: string
  type: QuestionType
  text: string
  topic: string
  departmentId: string | null
  department: string
  difficulty: Difficulty
  marks: number
  explanation: string
  options: QuestionOption[] | null
  numericAnswer: number | null
  tolerance: number | null
  acceptedAnswers: string[] | null
  testCases: TestCase[] | null
  /** A coding question can point at a practice problem; the student's submissions are its answer. */
  problemId?: string | null
  status: ReviewStatus
  source: 'seed' | 'faculty'
  editable: boolean
  usedIn: number
  updatedAt: string
}

export interface QuestionInput {
  type: QuestionType
  text: string
  topic: string
  departmentId: string | null
  difficulty: Difficulty
  marks: number
  explanation: string
  options: QuestionOption[] | null
  numericAnswer: number | null
  tolerance: number | null
  acceptedAnswers: string[] | null
  testCases: TestCase[] | null
  /** A coding question can point at a practice problem; the student's submissions are its answer. */
  problemId?: string | null
  status: ReviewStatus
}

export interface QuestionQuery {
  page: number
  size: number
  search?: string
  topic?: string
  difficulty?: string
  type?: string
  status?: string
}

export type QuestionPage = Page<QuestionRow>

export interface Proctoring {
  fullScreenRequired: boolean
  tabSwitchLogging: boolean
  cameraRequired: boolean
  microphoneRequired: boolean
  warningThreshold: number
}

export interface Section {
  id: string
  name: string
}

export interface PickedQuestion {
  questionId: string
  sectionId: string
  marks: number
}

export interface AssessmentInput {
  title: string
  track: Track
  departmentId: string | null
  durationMinutes: number
  totalMarks: number
  startsAt: string
  endsAt: string
  sections: Section[]
  questions: PickedQuestion[]
  proctoring: Proctoring
  maxAttempts: number
}

export interface FacultyAssessmentRow {
  id: string
  title: string
  track: Track
  department: string
  startsAt: string
  endsAt: string
  durationMinutes: number
  questionCount: number
  totalMarks: number
  published: boolean
  attempts: number
}

export interface QuestionInAssessment {
  questionId: string
  text: string
  topic: string
  type: QuestionType
  sectionId: string
  marks: number
}

export interface FacultyAssessmentDetail {
  id: string
  title: string
  track: Track
  departmentId: string | null
  department: string
  durationMinutes: number
  totalMarks: number
  startsAt: string
  endsAt: string
  sections: Section[]
  questions: QuestionInAssessment[]
  proctoring: Proctoring
  maxAttempts: number
  published: boolean
  attempts: number
  editable: boolean
}

export interface AttemptRow {
  id: string
  studentName: string
  rollNo: string
  attemptNo: number
  status: 'in_progress' | 'submitted' | 'auto_submitted'
  startedAt: string
  submittedAt: string | null
  score: number | null
  maxScore: number
  pendingCount: number
}

export interface PendingAnswer {
  attemptId: string
  questionId: string
  studentName: string
  rollNo: string
  questionText: string
  response: string[]
  acceptedAnswers: string[]
  marks: number
  explanation: string
}

// ---- student side -------------------------------------------------------------------------------

export type AssessmentStatus = 'upcoming' | 'available' | 'in_progress' | 'completed' | 'closed'

export interface Assessment {
  id: string
  title: string
  track: Track
  status: AssessmentStatus
  startsAt: string
  endsAt: string
  durationMinutes: number
  questionCount: number
  totalMarks: number
  maxAttempts: number
  attemptsUsed: number
  /** The open attempt, or the latest finished one. */
  attemptId: string | null
}

export interface AssessmentDetail extends Assessment {
  proctoring: Proctoring
  sections: string[]
}

export interface TakeQuestion {
  id: string
  prompt: string
  type: QuestionType
  options: string[]
  marks: number
  section: string
  /** The practice problem a coding question points at, if any. */
  problemId?: string | null
  problemTitle?: string | null
}

export interface SavedAnswer {
  questionId: string
  values: string[]
  flagged: boolean
}

export interface AttemptView {
  attemptId: string
  assessmentId: string
  title: string
  attemptNo: number
  status: 'in_progress' | 'submitted' | 'auto_submitted'
  startedAt: string
  deadlineAt: string
  serverNow: string
  questions: TakeQuestion[]
  answers: SavedAnswer[]
}

export interface SubmitResult {
  attemptId: string
  status: string
  score: number
  maxScore: number
  pendingCount: number
}

export interface TopicScore {
  topic: string
  correct: number
  total: number
}

export interface AnswerReview {
  questionId: string
  prompt: string
  type: QuestionType
  yourAnswer: string | null
  correctAnswer: string
  /** Null while a short answer waits for a teacher. */
  correct: boolean | null
  awarded: number | null
  marks: number
  explanation: string
}

export interface RecommendedPractice {
  topic: string
  reason: string
  to: string
}

export interface AttemptResult {
  attemptId: string
  assessmentId: string
  assessmentTitle: string
  score: number
  maxScore: number
  pendingCount: number
  accuracyPercent: number
  timeSpentSeconds: number
  autoSubmitted: boolean
  topics: TopicScore[]
  answers: AnswerReview[]
  recommended: RecommendedPractice[]
}

export interface ProgressPoint {
  at: string
  percent: number
}

export interface TopicProgress {
  topic: string
  latestPercent: number
  changePoints: number | null
  attempts: number
  lastActivityAt: string
  history: ProgressPoint[]
}

export interface ScoreSummary {
  assessmentTitle: string
  percent: number
  at: string
  attemptId: string
}
