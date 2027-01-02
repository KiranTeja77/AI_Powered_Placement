import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderScreen } from '../../__tests__/testing'
import CodingPage from '../CodingPage'
import ProblemListPage from '../ProblemListPage'

// The editor needs a real browser; a textarea stands in for it here.
vi.mock('../CodeEditor', () => ({
  default: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <textarea aria-label="Code" value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const fetchMock = vi.fn()
const json = (body: unknown, status = 200) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  )

const PROBLEM = {
  id: 'p1',
  title: 'Sum of evens',
  statement: 'Add up the **even** numbers.',
  constraints: ['1 <= n <= 1000'],
  difficulty: 'easy',
  topics: ['arrays'],
  starterCode: {
    python: '# python start',
    java: '// java start',
    cpp: '// cpp',
    javascript: '// js',
  },
  sampleTests: [{ position: 1, input: '3\n1 2 4\n', expectedOutput: '6\n', explanation: null }],
  similarUrl: 'https://example.org/practice',
  timeLimitMs: 2000,
  timeLimitsMs: { python: 3000, java: 4000, cpp: 2000, javascript: 3000 },
  solved: false,
}

beforeEach(() => vi.stubGlobal('fetch', fetchMock))
afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

function routeTo(handlers: Record<string, () => Promise<Response>>) {
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${new URL(url, 'http://x').pathname}`
    const handler = handlers[key]
    if (!handler) throw new Error(`unexpected request ${key}`)
    return handler()
  })
}

describe('problem list', () => {
  it('shows each problem with its difficulty, topics and status', async () => {
    const list = {
      items: [
        {
          id: 'p1',
          title: 'Sum of evens',
          difficulty: 'easy',
          topics: ['arrays'],
          solved: true,
          attempted: true,
        },
        {
          id: 'p2',
          title: 'Edit distance',
          difficulty: 'hard',
          topics: ['dp', 'strings'],
          solved: false,
          attempted: false,
        },
      ],
      total: 2,
      solved: 1,
      streakDays: 3,
    }
    routeTo({ 'GET /api/v1/student/coding/problems': () => json(list) })
    renderScreen(<ProblemListPage />, { route: '/s/practice', path: '/s/practice' })
    expect((await screen.findAllByText('Sum of evens')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Dynamic programming, Strings').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Not started').length).toBeGreaterThan(0)
    expect(screen.getByText('1 of 2')).toBeInTheDocument()
  })

  it('shows a designed empty state when nothing is published', async () => {
    routeTo({
      'GET /api/v1/student/coding/problems': () =>
        json({ items: [], total: 0, solved: 0, streakDays: 0 }),
    })
    renderScreen(<ProblemListPage />, { route: '/s/practice', path: '/s/practice' })
    expect(await screen.findByText('No problems yet')).toBeInTheDocument()
  })
})

describe('problem page', () => {
  const open = () =>
    renderScreen(<CodingPage />, { route: '/s/practice/coding/p1', path: '/s/practice/coding/:id' })

  it('starts from the starter code and keeps what was typed when the language changes', async () => {
    routeTo({
      'GET /api/v1/student/coding/problems/p1': () => json(PROBLEM),
      'GET /api/v1/student/coding/problems/p1/submissions': () => json([]),
    })
    open()
    const editor = await screen.findByLabelText('Code')
    expect(editor).toHaveValue('# python start')
    await userEvent.clear(editor)
    await userEvent.type(editor, 'print(1)')
    await userEvent.click(screen.getByRole('combobox', { name: 'Language' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Java' }))
    expect(screen.getByLabelText('Code')).toHaveValue('// java start')
    await userEvent.click(screen.getByRole('combobox', { name: 'Language' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Python' }))
    expect(screen.getByLabelText('Code')).toHaveValue('print(1)')
    expect(screen.getByText('No submissions yet')).toBeInTheDocument()
  })

  it('shows the time limit of the chosen language', async () => {
    routeTo({
      'GET /api/v1/student/coding/problems/p1': () => json(PROBLEM),
      'GET /api/v1/student/coding/problems/p1/submissions': () => json([]),
    })
    open()
    await screen.findByLabelText('Code')
    expect(screen.getByText(/In Python your code gets 3 seconds per test/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('combobox', { name: 'Language' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Java' }))
    expect(screen.getByText(/In Java your code gets 4 seconds per test/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('combobox', { name: 'Language' }))
    await userEvent.click(await screen.findByRole('option', { name: 'C++' }))
    expect(screen.getByText(/In C\+\+ your code gets 2 seconds per test/)).toBeInTheDocument()
  })

  it('run shows the sample results with the expected and actual output', async () => {
    routeTo({
      'GET /api/v1/student/coding/problems/p1': () => json(PROBLEM),
      'GET /api/v1/student/coding/problems/p1/submissions': () => json([]),
      'POST /api/v1/student/coding/problems/p1/run': () =>
        json({
          verdict: 'wrong_answer',
          passed: 0,
          total: 1,
          results: [
            {
              position: 1,
              label: 'Sample 1',
              verdict: 'wrong_answer',
              timeMs: 12,
              input: '3',
              expectedOutput: '6\n',
              actualOutput: '7\n',
            },
          ],
        }),
    })
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'Run' }))
    expect((await screen.findAllByText('Wrong answer')).length).toBeGreaterThan(0)
    expect(screen.getByText('0 of 1 sample tests passed')).toBeInTheDocument()
    expect(screen.getByText('Your output')).toBeInTheDocument()
  })

  it('submit shows pass or fail per test and never any hidden test data', async () => {
    routeTo({
      'GET /api/v1/student/coding/problems/p1': () => json(PROBLEM),
      'GET /api/v1/student/coding/problems/p1/submissions': () => json([]),
      'POST /api/v1/student/coding/problems/p1/submit': () =>
        json(
          {
            id: 's1',
            verdict: 'accepted',
            passed: 2,
            total: 2,
            runtimeMs: 40,
            results: [
              { position: 1, label: 'Sample 1', verdict: 'accepted', timeMs: 10 },
              { position: 2, label: 'Hidden 1', verdict: 'accepted', timeMs: 40 },
            ],
          },
          201,
        ),
    })
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'Submit' }))
    expect(await screen.findByText('Hidden 1')).toBeInTheDocument()
    const panel = screen.getByText('Hidden 1').closest('section') as HTMLElement
    expect(within(panel).queryByText('Your output')).not.toBeInTheDocument()
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
  })

  it('tells the student when the runner is unavailable and keeps their code', async () => {
    const { toast } = await import('sonner')
    routeTo({
      'GET /api/v1/student/coding/problems/p1': () => json(PROBLEM),
      'GET /api/v1/student/coding/problems/p1/submissions': () => json([]),
      'POST /api/v1/student/coding/problems/p1/run': () =>
        json(
          {
            type: 'about:blank',
            title: 'Service Unavailable',
            status: 503,
            detail: 'Code execution is unavailable. Try again in 30 seconds.',
          },
          503,
        ),
    })
    open()
    const editor = await screen.findByLabelText('Code')
    await userEvent.type(editor, ' # mine')
    await userEvent.click(screen.getByRole('button', { name: 'Run' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalled())
    expect(screen.getByLabelText('Code')).toHaveValue('# python start # mine')
    expect(screen.getByText('Nothing run yet')).toBeInTheDocument()
  })

  it('shows a not-found state for a problem that is not published', async () => {
    routeTo({
      'GET /api/v1/student/coding/problems/p1': () =>
        json({ type: 'about:blank', title: 'Not Found', status: 404 }, 404),
    })
    open()
    expect(await screen.findByText('Problem not found')).toBeInTheDocument()
  })
})
