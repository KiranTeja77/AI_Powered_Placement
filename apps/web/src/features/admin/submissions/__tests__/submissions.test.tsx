import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderScreen } from '@/features/student/__tests__/testing'
import SubmissionsPage from '../SubmissionsPage'

vi.mock('sonner', () => ({ toast: vi.fn() }))

const fetchMock = vi.fn()
const json = (body: unknown, status = 200) =>
  Promise.resolve(
    new Response(status === 204 ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  )

const row = {
  id: 's1',
  studentName: 'Asha Rao',
  studentEmail: 'asha@college.edu',
  problemId: 'p1',
  problemTitle: 'Two sum',
  language: 'python',
  verdict: 'accepted',
  passed: 9,
  total: 9,
  createdAt: '2027-01-01T10:00:00Z',
}

let calls: { method: string; url: string }[] = []

function serve(items: unknown[] = [row]) {
  calls = []
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const u = new URL(url, 'http://x')
    const method = init?.method ?? 'GET'
    calls.push({ method, url: u.pathname + u.search })
    if (u.pathname === '/api/v1/coding/manage/problems') return json([])
    if (u.pathname === '/api/v1/admin/coding/submissions' && method === 'GET')
      return json({ items, total: items.length, page: 0, size: 100 })
    if (u.pathname === '/api/v1/admin/coding/submissions/s1' && method === 'GET')
      return json({ ...row, rollNo: 'CS01', code: 'print(1)', runtimeMs: 12 })
    if (u.pathname === '/api/v1/admin/coding/submissions/s1' && method === 'DELETE')
      return json(null, 204)
    throw new Error(`unexpected request ${method} ${u.pathname}`)
  })
}

beforeEach(() => vi.stubGlobal('fetch', fetchMock))
afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

function first<T>(items: T[]): T {
  const [head] = items
  if (head === undefined) throw new Error('expected at least one match')
  return head
}

const open = () =>
  renderScreen(<SubmissionsPage />, { route: '/admin/submissions', path: '/admin/submissions' })

describe('admin submissions', () => {
  it('lists submissions with the verdict and tests passed', async () => {
    serve()
    open()
    expect((await screen.findAllByText('Asha Rao')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('9 of 9').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Accepted').length).toBeGreaterThan(0)
  })

  it('shows an empty state with the filters still visible', async () => {
    serve([])
    open()
    expect(await screen.findByText('No submissions yet')).toBeInTheDocument()
    expect(screen.getByLabelText('Student')).toBeInTheDocument()
  })

  it('sends the student filter to the server', async () => {
    serve()
    open()
    await screen.findAllByText('Asha Rao')
    await userEvent.type(screen.getByLabelText('Student'), 'asha')
    await waitFor(() => expect(calls.some((c) => c.url.includes('student=asha'))).toBe(true))
  })

  it('opens the code of a submission', async () => {
    serve()
    open()
    await userEvent.click(first(await screen.findAllByText('Asha Rao')))
    expect(await screen.findByLabelText('Submitted code')).toHaveTextContent('print(1)')
  })

  it('asks before deleting, then deletes', async () => {
    serve()
    open()
    await screen.findAllByText('Asha Rao')
    await userEvent.click(first(screen.getAllByRole('button', { name: /Actions for Asha Rao/ })))
    await userEvent.click(await screen.findByRole('menuitem', { name: /Delete/ }))
    expect(await screen.findByText('Delete this submission?')).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
    await userEvent.click(screen.getByRole('button', { name: 'Delete submission' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true))
  })
})
