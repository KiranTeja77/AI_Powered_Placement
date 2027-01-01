import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderScreen } from '@/features/student/__tests__/testing'
import { authApi } from '@/lib/api/auth-api'
import AssessmentResultsPage from '../assessments/AssessmentResultsPage'
import AssessmentsListPage from '../assessments/AssessmentsListPage'
import QuestionFormPage from '../questions/QuestionFormPage'
import QuestionsPage from '../questions/QuestionsPage'

const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }))
vi.mock('sonner', () => ({ toast }))
vi.mock('@/lib/api/auth-api', () => ({ authApi: { departments: vi.fn() } }))

const api = vi.hoisted(() => ({
  questions: vi.fn(),
  question: vi.fn(),
  createQuestion: vi.fn(),
  updateQuestion: vi.fn(),
  assessments: vi.fn(),
  assessment: vi.fn(),
  attempts: vi.fn(),
  pending: vi.fn(),
  mark: vi.fn(),
  publish: vi.fn(),
  unpublish: vi.fn(),
  deleteAssessment: vi.fn(),
}))
vi.mock('@/lib/api/assessment-api', () => ({ facultyApi: api, studentApi: {} }))

const user = userEvent.setup({ delay: null })

beforeEach(() => {
  Object.values(api).forEach((m) => m.mockReset())
  toast.mockClear()
  toast.error.mockClear()
  toast.success.mockClear()
  vi.mocked(authApi.departments).mockResolvedValue([
    { id: 'd1', code: 'CSE', name: 'Computer Science' },
  ])
})

const page = (items: unknown[]) => ({
  items,
  page: 0,
  size: 100,
  totalItems: items.length,
  totalPages: 1,
})

const QUESTION = {
  id: 'q1',
  text: 'Which structure has constant time lookup?',
  topic: 'DSA',
  department: 'All departments',
  difficulty: 'easy',
  type: 'mcq_single',
  marks: 1,
  status: 'approved',
  source: 'seed',
  editable: false,
  usedIn: 0,
}

describe('QuestionsPage', () => {
  it('shows the empty state for an empty bank', async () => {
    api.questions.mockResolvedValue(page([]))
    renderScreen(<QuestionsPage />)
    expect(await screen.findByText('No questions yet')).toBeInTheDocument()
  })

  it('lists questions from the server and asks for the filters it supports', async () => {
    api.questions.mockResolvedValue(page([QUESTION]))
    renderScreen(<QuestionsPage />)
    expect((await screen.findAllByText(QUESTION.text)).length).toBeGreaterThan(0)
    expect(api.questions).toHaveBeenCalledWith(expect.objectContaining({ page: 0, size: 100 }))
  })

  it('shows an error state when the bank cannot be loaded', async () => {
    api.questions.mockRejectedValue(new Error('down'))
    renderScreen(<QuestionsPage />)
    expect(await screen.findByRole('button', { name: /retry|try again/i })).toBeInTheDocument()
  })
})

describe('QuestionFormPage', () => {
  it('saves a new question to the API and shows the server field errors', async () => {
    const { ApiError } = await import('@/lib/api/errors')
    api.createQuestion.mockRejectedValueOnce(
      new ApiError({
        status: 400,
        message: 'Some fields need attention.',
        fieldErrors: { options: 'Options must be different' },
      }),
    )
    renderScreen(<QuestionFormPage />, { route: '/f/questions/new', path: '/f/questions/new' })
    await user.type(screen.getByLabelText('Question'), 'Which of these is a hash based structure?')
    await user.type(screen.getByLabelText('Option 1 text'), 'Array')
    await user.type(screen.getByLabelText('Option 2 text'), 'Hash table')
    await user.click(screen.getByRole('checkbox', { name: 'Option 2 is correct' }))
    await user.type(screen.getByLabelText('Explanation'), 'A hash table maps keys to buckets.')
    await user.type(screen.getByLabelText('Topic'), 'DSA')
    await user.click(screen.getByRole('combobox', { name: 'Department' }))
    await user.click(await screen.findByRole('option', { name: 'All departments' }))
    await user.click(screen.getByRole('button', { name: 'Save question' }))

    await waitFor(() => expect(api.createQuestion).toHaveBeenCalledTimes(1))
    expect(api.createQuestion).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'mcq_single',
        departmentId: null,
        status: 'approved',
        options: [
          { text: 'Array', correct: false },
          { text: 'Hash table', correct: true },
        ],
      }),
    )
    expect(await screen.findByText('Options must be different')).toBeInTheDocument()
  })

  it('shows a starter question read only', async () => {
    api.question.mockResolvedValue({
      ...QUESTION,
      departmentId: null,
      explanation: 'Hash tables are constant time on average.',
      options: [
        { text: 'List', correct: false },
        { text: 'Hash table', correct: true },
      ],
      numericAnswer: null,
      tolerance: null,
      acceptedAnswers: null,
      testCases: null,
      updatedAt: '2027-01-01T00:00:00Z',
    })
    renderScreen(<QuestionFormPage />, { route: '/f/questions/q1', path: '/f/questions/:id' })
    expect(await screen.findByRole('note')).toHaveTextContent('starter question')
    expect(screen.getByRole('button', { name: 'Save question' })).toBeDisabled()
  })
})

const ROW = {
  id: 'a1',
  title: 'Aptitude round 1',
  track: 'aptitude',
  department: 'All departments',
  startsAt: '2027-01-02T09:00:00Z',
  endsAt: '2027-01-09T09:00:00Z',
  durationMinutes: 30,
  questionCount: 10,
  totalMarks: 10,
  published: false,
  attempts: 0,
}

describe('AssessmentsListPage', () => {
  it('shows the empty state', async () => {
    api.assessments.mockResolvedValue([])
    renderScreen(<AssessmentsListPage />)
    expect(await screen.findByText('No assessments yet')).toBeInTheDocument()
  })

  it('publishes a draft from the row menu', async () => {
    api.assessments.mockResolvedValue([ROW])
    api.publish.mockResolvedValue({ ...ROW, published: true })
    renderScreen(<AssessmentsListPage />)
    const menus = await screen.findAllByRole('button', { name: 'Actions for Aptitude round 1' })
    await user.click(menus[0]!)
    await user.click(await screen.findByRole('menuitem', { name: 'Publish' }))
    await waitFor(() => expect(api.publish).toHaveBeenCalledWith('a1'))
  })

  it('asks before deleting', async () => {
    api.assessments.mockResolvedValue([ROW])
    api.deleteAssessment.mockResolvedValue(undefined)
    renderScreen(<AssessmentsListPage />)
    const menus = await screen.findAllByRole('button', { name: 'Actions for Aptitude round 1' })
    await user.click(menus[0]!)
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))
    expect(api.deleteAssessment).not.toHaveBeenCalled()
    await user.click(await screen.findByRole('button', { name: 'Delete assessment' }))
    await waitFor(() => expect(api.deleteAssessment).toHaveBeenCalledWith('a1'))
  })
})

describe('AssessmentResultsPage', () => {
  it('marks a short answer within its marks', async () => {
    api.assessment.mockResolvedValue({ id: 'a1', title: 'Aptitude round 1' })
    api.attempts.mockResolvedValue([])
    api.pending.mockResolvedValue([
      {
        attemptId: 'at1',
        questionId: 'q9',
        studentName: 'Asha Rao',
        rollNo: '21CS001',
        questionText: 'Explain hashing in one line.',
        response: ['Mapping keys to buckets'],
        acceptedAnswers: ['hash function'],
        marks: 2,
        explanation: '',
      },
    ])
    api.mark.mockResolvedValue(undefined)
    renderScreen(<AssessmentResultsPage />, {
      route: '/f/assessments/a1/results',
      path: '/f/assessments/:id/results',
    })
    const box = await screen.findByLabelText('Marks, out of 2')
    const save = screen.getByRole('button', { name: 'Save marks' })
    expect(save).toBeDisabled()
    await user.type(box, '5')
    expect(screen.getByRole('alert')).toHaveTextContent('from 0 to 2')
    expect(save).toBeDisabled()
    await user.clear(box)
    await user.type(box, '1.5')
    await user.click(save)
    await waitFor(() => expect(api.mark).toHaveBeenCalledWith('at1', 'q9', 1.5))
  })

  it('shows empty states when nothing has been taken', async () => {
    api.assessment.mockResolvedValue({ id: 'a1', title: 'Aptitude round 1' })
    api.attempts.mockResolvedValue([])
    api.pending.mockResolvedValue([])
    renderScreen(<AssessmentResultsPage />, {
      route: '/f/assessments/a1/results',
      path: '/f/assessments/:id/results',
    })
    expect(await screen.findByText('Nothing to mark')).toBeInTheDocument()
    expect(await screen.findByText('No attempts yet')).toBeInTheDocument()
  })
})
