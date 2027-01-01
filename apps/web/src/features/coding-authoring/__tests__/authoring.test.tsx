import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderScreen } from '@/features/student/__tests__/testing'
import ProblemFormPage from '../ProblemFormPage'
import ProblemsPage from '../ProblemsPage'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const fetchMock = vi.fn()
const json = (body: unknown, status = 200) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  )
const route = (handlers: Record<string, () => Promise<Response>>) =>
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${new URL(url, 'http://x').pathname}`
    const handler = handlers[key]
    if (!handler) throw new Error(`unexpected request ${key}`)
    return handler()
  })

beforeEach(() => vi.stubGlobal('fetch', fetchMock))
afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

describe('problems list', () => {
  it('shows tests, submissions and where each problem came from', async () => {
    route({
      'GET /api/v1/coding/manage/problems': () =>
        json([
          {
            id: 'a',
            title: 'Sum of evens',
            difficulty: 'easy',
            topics: ['arrays'],
            status: 'published',
            source: 'seed',
            sampleTests: 2,
            hiddenTests: 9,
            submissions: 4,
            editable: false,
          },
        ]),
    })
    renderScreen(<ProblemsPage base="/f/problems" home="/f" />, {
      route: '/f/problems',
      path: '/f/problems',
    })
    expect((await screen.findAllByText('Sum of evens')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('2 sample, 9 hidden').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Starter set').length).toBeGreaterThan(0)
  })

  it('shows an empty state with the header still visible', async () => {
    route({ 'GET /api/v1/coding/manage/problems': () => json([]) })
    renderScreen(<ProblemsPage base="/f/problems" home="/f" />, {
      route: '/f/problems',
      path: '/f/problems',
    })
    expect(await screen.findByText('No problems yet')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Coding problems' })).toBeInTheDocument()
  })
})

describe('problem form', () => {
  const create = () =>
    renderScreen(<ProblemFormPage base="/f/problems" home="/f" />, {
      route: '/f/problems/new',
      path: '/f/problems/new',
    })

  it('checks the fields before sending anything', async () => {
    create()
    await userEvent.click(screen.getByRole('button', { name: 'Save problem' }))
    expect(await screen.findByText('Enter a title')).toBeInTheDocument()
    expect(screen.getByText('Write the problem statement')).toBeInTheDocument()
    expect(screen.getByText('Add at least one topic')).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sends samples and hidden tests together and normalises the topics', async () => {
    route({ 'POST /api/v1/coding/manage/problems': () => json({ id: 'n' }, 201) })
    create()
    await userEvent.type(screen.getByLabelText('Title'), 'Add two')
    await userEvent.type(screen.getByLabelText('Statement'), 'Add the two numbers.')
    await userEvent.type(screen.getByLabelText('Topics'), 'Two Pointers, arrays')
    await userEvent.type(screen.getByLabelText('Test 1 expected output'), '3')
    await userEvent.type(screen.getByLabelText('Test 2 expected output'), '9')
    await userEvent.click(screen.getByRole('button', { name: 'Save problem' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const body = JSON.parse(fetchMock.mock.calls[0]![1].body as string) as {
      topics: string[]
      tests: { sample: boolean; output: string }[]
    }
    expect(body.topics).toEqual(['two-pointers', 'arrays'])
    expect(body.tests.map((t) => [t.sample, t.output])).toEqual([
      [true, '3'],
      [false, '9'],
    ])
  })

  it('requires at least one hidden test', async () => {
    create()
    await userEvent.type(screen.getByLabelText('Title'), 'Add two')
    await userEvent.type(screen.getByLabelText('Statement'), 'Add the two numbers.')
    await userEvent.type(screen.getByLabelText('Topics'), 'arrays')
    await userEvent.type(screen.getByLabelText('Test 1 expected output'), '3')
    await userEvent.type(screen.getByLabelText('Test 2 expected output'), '9')
    await userEvent.click(screen.getByLabelText('Test 2: show to students as a sample'))
    await userEvent.click(screen.getByRole('button', { name: 'Save problem' }))
    expect(await screen.findByText('Add at least one hidden test')).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows a starter problem read only', async () => {
    route({
      'GET /api/v1/coding/manage/problems/s1': () =>
        json({
          id: 's1',
          title: 'Sum of evens',
          statement: 'x',
          constraints: null,
          difficulty: 'easy',
          topics: ['arrays'],
          similarUrl: null,
          status: 'published',
          source: 'seed',
          editable: false,
          tests: [
            { position: 1, sample: true, input: '1', output: '1', explanation: null },
            { position: 2, sample: false, input: '2', output: '2', explanation: null },
          ],
        }),
    })
    renderScreen(<ProblemFormPage base="/f/problems" home="/f" />, {
      route: '/f/problems/s1',
      path: '/f/problems/:id',
    })
    expect(await screen.findByText(/starter problem/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save problem' })).toBeDisabled()
  })
})
