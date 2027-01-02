import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Assessment, AttemptResult, TopicProgress } from '@/lib/api/assessment-types'
import AssessmentsPage from '../assessments/AssessmentsPage'
import TakePage from '../assessments/TakePage'
import ProgressPage from '../progress/ProgressPage'
import ResultPage from '../results/ResultPage'
import { renderScreen } from './testing'

const api = vi.hoisted(() => ({
  assessments: vi.fn(),
  assessment: vi.fn(),
  start: vi.fn(),
  result: vi.fn(),
  progress: vi.fn(),
  scores: vi.fn(),
  saveAnswer: vi.fn(),
  submit: vi.fn(),
  claimSession: vi.fn(),
  heartbeat: vi.fn(),
  sendEvent: vi.fn(),
}))
vi.mock('@/lib/api/assessment-api', () => ({ studentApi: api, facultyApi: {} }))

const ASSESSMENT: Assessment = {
  id: 'as1',
  title: 'Aptitude round 1',
  track: 'aptitude',
  status: 'available',
  startsAt: '2027-01-01T09:00:00Z',
  endsAt: '2027-01-08T09:00:00Z',
  durationMinutes: 30,
  questionCount: 10,
  totalMarks: 10,
  maxAttempts: 1,
  attemptsUsed: 0,
  attemptId: null,
}

beforeEach(() => {
  Object.values(api).forEach((m) => m.mockReset())
  const held = { active: true, status: 'in_progress' }
  api.claimSession.mockResolvedValue(held)
  api.heartbeat.mockResolvedValue(held)
})

describe('AssessmentsPage', () => {
  it('shows an empty state per tab when there are no assessments', async () => {
    api.assessments.mockResolvedValue([])
    renderScreen(<AssessmentsPage />)
    expect(await screen.findByText('Nothing to take right now')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: /In progress/ }))
    expect(await screen.findByText('Nothing in progress')).toBeInTheDocument()
  })

  it('lists an open assessment with a Start link', async () => {
    api.assessments.mockResolvedValue([ASSESSMENT])
    renderScreen(<AssessmentsPage />)
    expect((await screen.findAllByText('Aptitude round 1')).length).toBeGreaterThan(0)
    for (const link of screen.getAllByRole('link', { name: /Start/ })) {
      expect(link).toHaveAttribute('href', '/s/assessments/as1/start')
    }
  })

  it('links the earlier result and a new attempt when attempts are left', async () => {
    api.assessments.mockResolvedValue([
      { ...ASSESSMENT, maxAttempts: 2, attemptsUsed: 1, attemptId: 'at9' },
    ])
    renderScreen(<AssessmentsPage />)
    const result = await screen.findAllByRole('link', { name: /Last result/ })
    expect(result[0]).toHaveAttribute('href', '/s/results/at9')
    expect(screen.getAllByRole('link', { name: /Start another attempt/ })[0]).toHaveAttribute(
      'href',
      '/s/assessments/as1/start',
    )
    expect(screen.getAllByText('1 of 2').length).toBeGreaterThan(0)
  })

  it('offers Resume for an assessment in progress', async () => {
    api.assessments.mockResolvedValue([{ ...ASSESSMENT, status: 'in_progress', attemptId: 'at1' }])
    renderScreen(<AssessmentsPage />, { route: '/s/assessments?tab=in_progress' })
    const links = await screen.findAllByRole('link', { name: /Resume/ })
    for (const link of links) expect(link).toHaveAttribute('href', '/s/assessments/as1/take')
  })

  it('shows an error state with a retry when the list fails', async () => {
    api.assessments.mockRejectedValue(new Error('boom'))
    renderScreen(<AssessmentsPage />)
    expect(await screen.findByRole('button', { name: /retry|try again/i })).toBeInTheDocument()
  })
})

describe('TakePage', () => {
  it('starts the attempt once and shows a question', async () => {
    api.start.mockResolvedValue({
      attemptId: 'at1',
      assessmentId: 'as1',
      title: 'Aptitude round 1',
      attemptNo: 1,
      status: 'in_progress',
      startedAt: '2027-01-01T10:00:00Z',
      deadlineAt: '2027-01-01T10:30:00Z',
      serverNow: '2027-01-01T10:00:00Z',
      questions: [
        {
          id: 'q1',
          type: 'numeric',
          prompt: 'What is 6 times 7?',
          options: [],
          marks: 1,
          section: 'A',
        },
      ],
      answers: [],
      proctoring: {
        level: 'off',
        warnings: 0,
        warningLimit: 5,
        autoSubmit: false,
        exempt: false,
        cameraFallback: false,
      },
    })
    renderScreen(<TakePage />, {
      route: '/s/assessments/as1/take',
      path: '/s/assessments/:id/take',
    })
    expect(await screen.findByText('What is 6 times 7?')).toBeInTheDocument()
    expect(api.start).toHaveBeenCalledTimes(1)
    expect(api.start).toHaveBeenCalledWith('as1')
    expect(screen.getByRole('timer')).toHaveTextContent('30:00')
  })

  it('explains why an attempt cannot be started', async () => {
    const { ApiError } = await import('@/lib/api/errors')
    api.start.mockRejectedValue(new ApiError({ status: 409, message: 'No attempts left.' }))
    renderScreen(<TakePage />, {
      route: '/s/assessments/as1/take',
      path: '/s/assessments/:id/take',
    })
    expect(await screen.findByText('This assessment cannot be started')).toBeInTheDocument()
    expect(screen.getByText('No attempts left.')).toBeInTheDocument()
  })
})

describe('ResultPage', () => {
  it('shows the result of an attempt', async () => {
    const result: AttemptResult = {
      attemptId: 'at1',
      assessmentId: 'as1',
      assessmentTitle: 'Aptitude round 1',
      score: 7,
      maxScore: 10,
      pendingCount: 0,
      accuracyPercent: 70,
      timeSpentSeconds: 600,
      autoSubmitted: false,
      topics: [{ topic: 'Quantitative aptitude', correct: 7, total: 10 }],
      answers: [
        {
          questionId: 'q1',
          prompt: 'Six times seven?',
          type: 'numeric',
          yourAnswer: '42',
          correctAnswer: '42',
          correct: true,
          awarded: 1,
          marks: 1,
          explanation: 'Six sevens are forty-two.',
        },
      ],
      recommended: [],
    }
    api.result.mockResolvedValue(result)
    renderScreen(<ResultPage />, { route: '/s/results/at1', path: '/s/results/:attemptId' })
    expect(await screen.findByText('7 of 10')).toBeInTheDocument()
    expect(screen.getByText('70%')).toBeInTheDocument()
  })

  it('shows the designed empty state when the result is not found', async () => {
    const { ApiError } = await import('@/lib/api/errors')
    api.result.mockRejectedValue(new ApiError({ status: 404, message: 'Not found' }))
    renderScreen(<ResultPage />, { route: '/s/results/x', path: '/s/results/:attemptId' })
    expect(await screen.findByText('No result to show')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Result', level: 1 })).toBeInTheDocument()
  })

  it('keeps the heading and offers a retry when the result cannot be loaded', async () => {
    api.result.mockRejectedValue(new Error('down'))
    renderScreen(<ResultPage />, { route: '/s/results/x', path: '/s/results/:attemptId' })
    expect(await screen.findByRole('button', { name: /retry|try again/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Result', level: 1 })).toBeInTheDocument()
  })
})

describe('ProgressPage', () => {
  it('shows empty states for the chart and the table with no attempts', async () => {
    api.progress.mockResolvedValue([])
    renderScreen(<ProgressPage />)
    expect(await screen.findByText('No trend to show yet')).toBeInTheDocument()
    expect(screen.getByText('No progress to show yet')).toBeInTheDocument()
  })

  it('lists each topic with its latest score', async () => {
    const topic: TopicProgress = {
      topic: 'Databases',
      latestPercent: 80,
      changePoints: 10,
      attempts: 2,
      lastActivityAt: '2027-01-01T10:00:00Z',
      history: [
        { at: '2026-12-20T10:00:00Z', percent: 70 },
        { at: '2027-01-01T10:00:00Z', percent: 80 },
      ],
    }
    api.progress.mockResolvedValue([topic])
    renderScreen(<ProgressPage />)
    expect(await screen.findByRole('cell', { name: '80%' })).toBeInTheDocument()
    expect(screen.getAllByText('Up 10 points').length).toBeGreaterThan(0)
    expect(screen.getByText('Score trend by topic')).toBeInTheDocument()
  })
})
