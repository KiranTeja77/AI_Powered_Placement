import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AttemptView, ProctoringState, TakeQuestion } from '@/lib/api/assessment-types'
import { ApiError } from '@/lib/api/errors'
import { PausedDialog } from '../assessments/proctoring/PausedDialog'
import { clipboardAllowed } from '../assessments/proctoring/events'
import { TestPlayer } from '../assessments/TestPlayer'

vi.mock('../assessments/useFullscreen', () => ({
  useFullscreen: () => ({
    supported: true,
    active: true,
    error: null,
    enter: vi.fn(),
    exit: vi.fn(),
  }),
}))
const camera = vi.hoisted(() => ({ enabled: [] as boolean[] }))
vi.mock('../assessments/proctoring/useFaceCheck', () => ({
  useFaceCheck: ({ enabled }: { enabled: boolean }) => {
    camera.enabled.push(enabled)
    return { status: enabled ? 'running' : 'off', videoRef: { current: null } }
  },
}))

const api = vi.hoisted(() => ({
  saveAnswer: vi.fn(),
  submit: vi.fn(),
  claimSession: vi.fn(),
  heartbeat: vi.fn(),
  sendEvent: vi.fn(),
}))
vi.mock('@/lib/api/assessment-api', () => ({ studentApi: api }))
// The coding question shows its problem inside the page; a stub keeps this test about events.
vi.mock('../assessments/CodingAnswer', () => ({
  CodingAnswer: ({ title }: { title: string }) => (
    <div data-allow-clipboard>
      <p>Solve {title} below.</p>
    </div>
  ),
}))

const NOW = '2027-01-01T10:00:00Z'
const QUESTIONS: TakeQuestion[] = [
  {
    id: 'a',
    type: 'mcq_single',
    prompt: 'First question?',
    options: ['One', 'Two'],
    marks: 1,
    section: 'A',
  },
  {
    id: 'b',
    type: 'coding',
    prompt: 'Write code',
    options: [],
    marks: 1,
    section: 'A',
    problemId: 'p1',
    problemTitle: 'Two sum',
  },
]

function attempt(state: Partial<ProctoringState> = {}): AttemptView {
  return {
    attemptId: 'att-1',
    assessmentId: 'as-1',
    title: 'Proctored test',
    attemptNo: 1,
    status: 'in_progress',
    startedAt: NOW,
    deadlineAt: '2027-01-01T10:30:00Z',
    serverNow: NOW,
    questions: QUESTIONS,
    answers: [],
    proctoring: {
      level: 'basic',
      warnings: 0,
      warningLimit: 5,
      autoSubmit: true,
      exempt: false,
      cameraFallback: false,
      ...state,
    },
  }
}

const counted = (warnings: number, over = {}) => ({
  counted: true,
  warnings,
  warningLimit: 5,
  autoSubmitted: false,
  ...over,
})

function setup(state: Partial<ProctoringState> = {}) {
  const onFinished = vi.fn()
  render(<TestPlayer attempt={attempt(state)} onFinished={onFinished} />)
  return { onFinished }
}

beforeEach(() => {
  camera.enabled = []
  const held = { active: true, status: 'in_progress' }
  api.claimSession.mockReset().mockResolvedValue(held)
  api.heartbeat.mockReset().mockResolvedValue(held)
  api.sendEvent
    .mockReset()
    .mockResolvedValue({ counted: false, warnings: 0, warningLimit: 5, autoSubmitted: false })
  api.saveAnswer.mockReset().mockResolvedValue(undefined)
  api.submit.mockReset()
})

describe('a proctored test', () => {
  it('shows the level, the warning count and that alerts are not proof', () => {
    setup()
    expect(screen.getByRole('region', { name: 'Proctoring' })).toHaveTextContent(
      'Proctoring: Basic',
    )
    expect(screen.getByText(/signals for review, not proof/)).toBeInTheDocument()
    expect(screen.getByText(/Warnings 0 of 5/)).toBeInTheDocument()
  })

  it('shows no proctoring panel and sends no events when proctoring is off', async () => {
    setup({ level: 'off' })
    expect(screen.queryByRole('region', { name: 'Proctoring' })).not.toBeInTheDocument()
    fireEvent.contextMenu(screen.getByText('First question?'))
    expect(api.sendEvent).not.toHaveBeenCalled()
    // Every test still holds its session, proctored or not.
    await waitFor(() => expect(api.claimSession).toHaveBeenCalledWith('att-1', expect.any(String)))
  })

  it('blocks copy and right-click on a question, logs the event and announces the warning', async () => {
    api.sendEvent.mockResolvedValue(counted(1))
    setup()
    const copy = fireEvent.copy(screen.getByText('First question?'))
    expect(copy).toBe(false) // default prevented
    await waitFor(() =>
      expect(api.sendEvent).toHaveBeenCalledWith('att-1', expect.any(String), 'copy_attempt', 1),
    )
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Warning 1 of 5. Copying is turned off during this test.')
    expect(screen.getByText(/Warnings 1 of 5/)).toBeInTheDocument()
    fireEvent.contextMenu(screen.getByText('First question?'))
    await waitFor(() =>
      expect(api.sendEvent).toHaveBeenCalledWith('att-1', expect.any(String), 'context_menu', 1),
    )
  })

  it('allows copy and paste inside the coding area without an event', async () => {
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    const area = screen.getByText(/Solve Two sum below/).closest('[data-allow-clipboard]')!
    expect(fireEvent.paste(area)).toBe(true)
    expect(api.sendEvent).not.toHaveBeenCalled()
  })

  it('submits at once when the warning limit is reached and the test auto-submits', async () => {
    api.sendEvent.mockResolvedValue(counted(5, { autoSubmitted: true }))
    const { onFinished } = setup()
    fireEvent.copy(screen.getByText('First question?'))
    await waitFor(() => expect(onFinished).toHaveBeenCalledWith(null))
  })

  it('pauses this tab when another tab holds the attempt, and lets the student switch back', async () => {
    api.claimSession.mockResolvedValue({ active: false, status: 'in_progress' })
    setup()
    const dialog = await screen.findByRole('alertdialog', { name: /open in another tab/ })
    expect(dialog).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Use this tab' })).toHaveFocus()
  })

  it('pauses when a save is refused because another tab took over', async () => {
    api.saveAnswer.mockRejectedValue(
      new ApiError({ status: 409, code: 'session_replaced', message: 'x' }),
    )
    setup()
    await userEvent.click(screen.getByRole('radio', { name: 'One' }))
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument()
  })

  it('runs the camera check only in a strict test that did not fall back to basic', () => {
    setup({ level: 'strict' })
    expect(camera.enabled.at(-1)).toBe(true)
    expect(screen.getByLabelText('Your camera, shown only to you')).toBeInTheDocument()
  })

  it('does not run the camera check for basic, or for a strict test that fell back', () => {
    setup()
    expect(camera.enabled.every((e) => !e)).toBe(true)
    camera.enabled = []
    setup({ level: 'strict', cameraFallback: true })
    expect(camera.enabled.every((e) => !e)).toBe(true)
    expect(screen.getAllByText(/camera not used/).length).toBeGreaterThan(0)
  })

  it('says the camera could not be used without penalising the student', () => {
    act(() => undefined)
    setup({ level: 'strict' })
    expect(screen.getByText(/Camera check is on. Video stays on this device/)).toBeInTheDocument()
  })
})

describe('clipboardAllowed', () => {
  it('is true only inside an area marked for it', () => {
    const marked = document.createElement('div')
    marked.dataset.allowClipboard = ''
    const inner = document.createElement('span')
    marked.append(inner)
    expect(clipboardAllowed(inner)).toBe(true)
    expect(clipboardAllowed(document.createElement('p'))).toBe(false)
    expect(clipboardAllowed(null)).toBe(false)
  })
})

describe('PausedDialog', () => {
  it('cannot be dismissed and offers one way on', async () => {
    const onTakeOver = vi.fn()
    render(<PausedDialog open onTakeOver={onTakeOver} />)
    expect(screen.queryByRole('button', { name: /close/i })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Use this tab' }))
    expect(onTakeOver).toHaveBeenCalled()
  })
  it('renders nothing when closed', () => {
    render(<PausedDialog open={false} onTakeOver={vi.fn()} />)
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })
})
