import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AttemptView, TakeQuestion } from '@/lib/api/assessment-types'
import { ApiError } from '@/lib/api/errors'
import { TestPlayer } from '../assessments/TestPlayer'

const fullscreen = vi.hoisted(() => ({ value: { supported: true, active: true, error: null } }))
vi.mock('../assessments/useFullscreen', () => ({
  useFullscreen: () => ({ ...fullscreen.value, enter: vi.fn(), exit: vi.fn() }),
}))

const api = vi.hoisted(() => ({
  saveAnswer: vi.fn(),
  submit: vi.fn(),
  claimSession: vi.fn(),
  heartbeat: vi.fn(),
  sendEvent: vi.fn(),
}))
vi.mock('@/lib/api/assessment-api', () => ({ studentApi: api }))

const coding = vi.hoisted(() => ({ problem: vi.fn() }))
vi.mock('@/lib/api/coding-api', () => ({ codingApi: coding }))
// Monaco needs a real browser; a plain text area stands in for it here.
vi.mock('../practice/CodeEditor', () => ({
  default: ({ value }: { value: string }) => <textarea aria-label="Code" defaultValue={value} />,
}))

const base = { marks: 1, section: 'Section A' }
const QUESTIONS: TakeQuestion[] = [
  { ...base, id: 'a', type: 'mcq_single', prompt: 'First question?', options: ['One', 'Two'] },
  { ...base, id: 'b', type: 'mcq_single', prompt: 'Second question?', options: ['Red', 'Blue'] },
  { ...base, id: 'c', type: 'mcq_single', prompt: 'Third question?', options: ['Yes', 'No'] },
]

const NOW = '2027-01-01T10:00:00Z'

function attempt(over: Partial<AttemptView> = {}): AttemptView {
  return {
    attemptId: 'att-1',
    assessmentId: 'as-1',
    title: 'Practice test',
    attemptNo: 1,
    status: 'in_progress',
    startedAt: NOW,
    deadlineAt: '2027-01-01T10:10:00Z',
    serverNow: NOW,
    questions: QUESTIONS,
    answers: [],
    proctoring: {
      level: 'off',
      warnings: 0,
      warningLimit: 5,
      autoSubmit: false,
      exempt: false,
      cameraFallback: false,
    },
    ...over,
  }
}

function setup(over: Partial<AttemptView> = {}, props: { monitored?: boolean } = {}) {
  const onFinished = vi.fn()
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <TestPlayer attempt={attempt(over)} onFinished={onFinished} {...props} />
    </QueryClientProvider>,
  )
  return { onFinished }
}

beforeEach(() => {
  fullscreen.value = { supported: true, active: true, error: null }
  const held = { active: true, status: 'in_progress', serverNow: NOW }
  api.claimSession.mockReset().mockResolvedValue(held)
  api.heartbeat.mockReset().mockResolvedValue(held)
  api.sendEvent
    .mockReset()
    .mockResolvedValue({ counted: false, warnings: 0, warningLimit: 5, autoSubmitted: false })
  api.saveAnswer.mockReset().mockResolvedValue(undefined)
  api.submit.mockReset().mockResolvedValue({
    attemptId: 'att-1',
    status: 'submitted',
    score: 1,
    maxScore: 3,
    pendingCount: 0,
  })
})
afterEach(() => vi.useRealTimers())

describe('TestPlayer', () => {
  it('shows the question, the server deadline as the timer and the save state', () => {
    setup()
    expect(screen.getByText('First question?')).toBeInTheDocument()
    expect(screen.getByText('Question 1 of 3')).toBeInTheDocument()
    expect(screen.getByRole('timer')).toHaveTextContent('10:00')
    expect(screen.getByText('All answers saved')).toBeInTheDocument()
  })

  it('shows the monitoring notice only when the test is monitored', () => {
    setup({}, { monitored: true })
    expect(screen.getByRole('note')).toHaveTextContent('Alerts are for review, not proof')
  })

  it('does not show the monitoring notice on an unmonitored test', () => {
    setup()
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
  })

  it('moves with Previous and Next and from the palette', async () => {
    setup()
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByText('Second question?')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^Question 3/ }))
    expect(screen.getByText('Third question?')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Review and submit' })).toBeInTheDocument()
  })

  it('resumes the saved answers and marks for review from the server', () => {
    setup({ answers: [{ questionId: 'a', values: ['Two'], flagged: true }] })
    expect(screen.getByRole('radio', { name: 'Two' })).toBeChecked()
    const palette = screen.getByRole('navigation', { name: 'Question palette' })
    expect(
      within(palette).getByRole('button', { name: /^Question 1, answered, marked for review/ }),
    ).toBeVisible()
  })

  it('marks a question answered in the palette, and can clear the answer', async () => {
    setup()
    const palette = screen.getByRole('navigation', { name: 'Question palette' })
    expect(within(palette).getByRole('button', { name: /^Question 1, not answered/ })).toBeVisible()
    await userEvent.click(screen.getByRole('radio', { name: 'Two' }))
    expect(within(palette).getByRole('button', { name: /^Question 1, answered/ })).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Clear answer' }))
    expect(within(palette).getByRole('button', { name: /^Question 1, not answered/ })).toBeVisible()
  })

  it('saves an answer to the server a moment after it changes', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    setup()
    await userEvent.click(screen.getByRole('radio', { name: 'Two' }))
    expect(api.saveAnswer).not.toHaveBeenCalled()
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(api.saveAnswer).toHaveBeenCalledWith('att-1', 'a', ['Two'], false, expect.any(String))
    expect(screen.getByText('All answers saved')).toBeInTheDocument()
  })

  it('says so when a save fails and tries again', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    api.saveAnswer.mockRejectedValueOnce(new Error('offline'))
    setup()
    await userEvent.click(screen.getByRole('radio', { name: 'One' }))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(screen.getByText('Not saved, trying again')).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(4500))
    expect(api.saveAnswer).toHaveBeenCalledTimes(2)
    expect(screen.getByText('All answers saved')).toBeInTheDocument()
  })

  it('marks a question for review and says so in the palette', async () => {
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'Mark for review' }))
    expect(screen.getByRole('button', { name: 'Marked for review' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(
      screen.getByRole('button', { name: /^Question 1, not answered, marked for review/ }),
    ).toBeVisible()
  })

  it('asks before submitting, saves what is waiting, then submits to the server', async () => {
    const { onFinished } = setup()
    await userEvent.click(screen.getByRole('radio', { name: 'One' }))
    await userEvent.click(screen.getByRole('button', { name: 'Submit assessment' }))
    const dialog = await screen.findByRole('dialog', { name: 'Submit this assessment' })
    expect(dialog).toHaveTextContent('1 of 3 questions answered')
    expect(dialog).toHaveTextContent('2 not answered')
    expect(api.submit).not.toHaveBeenCalled()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Keep working' }))
    expect(api.submit).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Submit assessment' }))
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Submit assessment' }),
    )
    expect(api.saveAnswer).toHaveBeenCalledWith('att-1', 'a', ['One'], false, expect.any(String))
    expect(api.submit).toHaveBeenCalledWith('att-1')
    expect(onFinished).toHaveBeenCalledWith(expect.objectContaining({ score: 1 }))
  })

  it('submits by itself when the server deadline passes', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const { onFinished } = setup({ deadlineAt: '2027-01-01T10:00:03Z' })
    expect(screen.getByRole('timer')).toHaveTextContent('0:03')
    await act(() => vi.advanceTimersByTimeAsync(3100))
    expect(screen.getByRole('timer')).toHaveTextContent('0:00')
    expect(api.submit).toHaveBeenCalledTimes(1)
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(api.submit).toHaveBeenCalledTimes(1)
    expect(onFinished).toHaveBeenCalledTimes(1)
  })

  it('goes to the result when the server says the attempt is already closed', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    api.saveAnswer.mockRejectedValueOnce(
      new ApiError({ status: 409, code: 'attempt_closed', message: 'The attempt is closed.' }),
    )
    const { onFinished } = setup()
    await userEvent.click(screen.getByRole('radio', { name: 'One' }))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(onFinished).toHaveBeenCalledWith(null)
  })

  it('warns when full screen is left, only on monitored tests', () => {
    fullscreen.value = { supported: true, active: false, error: null }
    const { unmount } = render(<TestPlayer attempt={attempt()} onFinished={vi.fn()} />)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    unmount()

    render(<TestPlayer attempt={attempt()} monitored expectFullscreen onFinished={vi.fn()} />)
    expect(screen.getByRole('alert')).toHaveTextContent('You left full screen')
    expect(screen.getByRole('button', { name: 'Return to full screen' })).toBeInTheDocument()
  })
})

describe('coding questions', () => {
  it('shows the problem and editor inside the page', async () => {
    const question: TakeQuestion = {
      ...base,
      id: 'k',
      type: 'coding',
      prompt: 'Sum the even numbers.',
      options: [],
      problemId: 'p-1',
      problemTitle: 'Sum of the even numbers',
    }
    coding.problem.mockResolvedValue({
      id: 'p-1',
      title: 'Sum of the even numbers',
      statement: 'Add up the even numbers in the list.',
      constraints: [],
      difficulty: 'easy',
      topics: ['arrays'],
      starterCode: { python: '', java: '', cpp: '', javascript: '' },
      sampleTests: [],
      similarUrl: null,
      timeLimitMs: 2000,
      timeLimitsMs: { python: 3000, java: 4000, cpp: 2000, javascript: 3000 },
      solved: false,
    })
    setup({ questions: [question] })
    // The problem, the editor and the buttons are in the page; nothing opens in another tab.
    expect(await screen.findByRole('heading', { name: 'Problem' })).toBeInTheDocument()
    expect(screen.getByText('Add up the even numbers in the list.')).toBeInTheDocument()
    expect(await screen.findByLabelText('Code')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Run' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Submit' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /new tab/i })).not.toBeInTheDocument()
  })

  it('says a teacher marks a coding question that has no practice problem', () => {
    const coding: TakeQuestion = {
      ...base,
      id: 'k',
      type: 'coding',
      prompt: 'Write a loop.',
      options: [],
    }
    setup({ questions: [coding] })
    expect(screen.getByText('A teacher marks this question after you submit.')).toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })
})
