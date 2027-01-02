/** Shapes returned by /api/v1/student/coding and /api/v1/coding/manage. Mirrors the API's CodingDtos. */

export type Difficulty = 'easy' | 'medium' | 'hard'
export type CodeLanguage = 'python' | 'java' | 'cpp' | 'javascript'
export type VerdictCode =
  'accepted' | 'wrong_answer' | 'time_limit' | 'runtime_error' | 'compile_error'

export interface ProblemRow {
  id: string
  title: string
  difficulty: Difficulty
  topics: string[]
  solved: boolean
  attempted: boolean
}

export interface ProblemList {
  items: ProblemRow[]
  total: number
  solved: number
  streakDays: number
}

export interface ProblemQuery {
  difficulty?: string
  topic?: string
  solved?: string
  search?: string
}

export interface SampleTest {
  position: number
  input: string
  expectedOutput: string
  explanation: string | null
}

export interface ProblemDetail {
  id: string
  title: string
  statement: string
  constraints: string[]
  difficulty: Difficulty
  topics: string[]
  starterCode: Record<CodeLanguage, string>
  sampleTests: SampleTest[]
  similarUrl: string | null
  /** The problem's base limit per test. */
  timeLimitMs: number
  /** The limit per test in each language: the base limit times the language's factor. */
  timeLimitsMs: Record<CodeLanguage, number>
  solved: boolean
}

export interface SampleResult {
  position: number
  label: string
  verdict: VerdictCode
  timeMs: number
  input: string
  expectedOutput: string
  actualOutput: string
}

export interface RunResponse {
  verdict: VerdictCode
  passed: number
  total: number
  results: SampleResult[]
}

export interface TestOutcome {
  position: number
  label: string
  verdict: VerdictCode
  timeMs: number
}

export interface SubmitResponse {
  id: string
  verdict: VerdictCode
  passed: number
  total: number
  runtimeMs: number | null
  results: TestOutcome[]
}

export interface SubmissionRow {
  id: string
  language: CodeLanguage
  verdict: VerdictCode
  passed: number
  total: number
  runtimeMs: number | null
  createdAt: string
}

export interface SubmissionDetail extends SubmissionRow {
  problemId: string
  code: string
  results: TestOutcome[]
}

export interface Tally {
  solved: number
  total: number
}

export interface TopicTally extends Tally {
  topic: string
}

export interface CodingStats {
  solved: number
  total: number
  streakDays: number
  byDifficulty: Record<string, Tally>
  byTopic: TopicTally[]
}

// ---- faculty and admin ----------------------------------------------------------------------------

export interface TestInput {
  sample: boolean
  input: string
  output: string
  explanation: string
}

export interface ProblemInput {
  title: string
  statement: string
  constraints: string
  difficulty: Difficulty
  topics: string[]
  similarUrl: string
  status: 'draft' | 'published'
  tests: TestInput[]
}

export interface AdminProblemRow {
  id: string
  title: string
  difficulty: Difficulty
  topics: string[]
  status: 'draft' | 'published'
  source: 'seed' | 'faculty'
  sampleTests: number
  hiddenTests: number
  submissions: number
  editable: boolean
}

export interface AdminTest {
  position: number
  sample: boolean
  input: string
  output: string
  explanation: string | null
}

export interface AdminProblemDetail {
  id: string
  title: string
  statement: string
  constraints: string | null
  difficulty: Difficulty
  topics: string[]
  similarUrl: string | null
  status: 'draft' | 'published'
  source: 'seed' | 'faculty'
  editable: boolean
  tests: AdminTest[]
}

export interface AdminSubmissionRow {
  id: string
  studentName: string
  studentEmail: string
  problemId: string
  problemTitle: string
  language: CodeLanguage
  verdict: VerdictCode
  passed: number
  total: number
  createdAt: string
}

export interface AdminSubmissionPage {
  items: AdminSubmissionRow[]
  total: number
  page: number
  size: number
}

export interface AdminSubmissionDetail extends AdminSubmissionRow {
  rollNo: string | null
  code: string
  runtimeMs: number | null
}

export interface SubmissionQuery {
  student?: string
  problemId?: string
  verdict?: string
  from?: string
  to?: string
}
