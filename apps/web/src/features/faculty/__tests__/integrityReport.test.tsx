import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderScreen } from '../../student/__tests__/testing'
import { exemptionSchema } from '../proctoring/exemptionSchema'
import ProctoringPage from '../proctoring/ProctoringPage'

const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }))
vi.mock('sonner', () => ({ toast }))

const api = vi.hoisted(() => ({
  assessments: vi.fn(),
  proctorAttempts: vi.fn(),
  proctorAttempt: vi.fn(),
  review: vi.fn(),
  exemptions: vi.fn(),
  exempt: vi.fn(),
  removeExemption: vi.fn(),
}))
vi.mock('@/lib/api/assessment-api', () => ({ facultyApi: api, studentApi: {} }))

const ROW = {
  id: 'at1',
  assessmentId: 'as1',
  assessmentTitle: 'Aptitude round 1',
  studentName: 'Asha Rao',
  rollNo: '21CS001',
  level: 'basic',
  warnings: 3,
  warningLimit: 5,
  eventCount: 4,
  autoSubmitted: true,
  exempt: true,
  status: 'auto_submitted',
  outcome: null,
  startedAt: '2027-01-01T10:00:00Z',
}
const DETAIL = {
  attempt: ROW,
  autoReason: 'warnings',
  note: null,
  countsByType: { tab_hidden: 2, fullscreen_exit: 1 },
  events: [
    { id: 'e1', type: 'tab_hidden', at: '2027-01-01T10:05:00Z', questionNo: 2, counted: true },
    { id: 'e2', type: 'tab_visible', at: '2027-01-01T10:05:09Z', questionNo: 2, counted: false },
  ],
}

beforeEach(() => {
  Object.values(api).forEach((m) => m.mockReset())
  toast.mockClear()
  toast.success.mockClear()
  api.assessments.mockResolvedValue([{ id: 'as1', title: 'Aptitude round 1' }])
  api.proctorAttempts.mockResolvedValue([ROW])
  api.proctorAttempt.mockResolvedValue(DETAIL)
  api.exemptions.mockResolvedValue([])
})

async function openAsha() {
  const buttons = await screen.findAllByRole('button', { name: /Review Asha Rao/ })
  await userEvent.click(buttons[0]!)
}

describe('integrity report', () => {
  it('lists attempts with warnings, events, auto-submit and the exempt mark, and says alerts are not proof', async () => {
    renderScreen(<ProctoringPage />)
    expect((await screen.findAllByText('Asha Rao')).length).toBeGreaterThan(0)
    expect(screen.getByRole('note')).toHaveTextContent('signals for review, not proof')
    expect(screen.getAllByText('3 of 5').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Exempt').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Not reviewed').length).toBeGreaterThan(0)
    expect(screen.getByText('Select an attempt')).toBeInTheDocument()
  })

  it('shows an empty state when nothing has been proctored', async () => {
    api.proctorAttempts.mockResolvedValue([])
    renderScreen(<ProctoringPage />)
    expect(await screen.findByText('Nothing to review')).toBeInTheDocument()
  })

  it('opens the timeline and the counts of an attempt', async () => {
    renderScreen(<ProctoringPage />)
    await openAsha()
    const region = await screen.findByRole('region', { name: 'Review of Asha Rao' })
    expect(
      await within(region).findByText(/Submitted when the warning limit was reached/),
    ).toBeInTheDocument()
    expect(
      within(region).getByText('You switched to another tab or window.', { selector: 'dt' }),
    ).toBeInTheDocument()
    expect(within(region).getByText('Returned to the test tab.')).toBeInTheDocument()
    expect(within(region).getByText(/Not counted/)).toBeInTheDocument()
  })

  it('says no events were flagged when only consent and returns are in the timeline', async () => {
    api.proctorAttempt.mockResolvedValue({
      ...DETAIL,
      countsByType: {},
      events: [
        {
          id: 'e0',
          type: 'consent_given',
          at: '2027-01-01T10:00:00Z',
          questionNo: null,
          counted: false,
        },
        {
          id: 'e2',
          type: 'tab_visible',
          at: '2027-01-01T10:05:09Z',
          questionNo: 2,
          counted: false,
        },
      ],
    })
    renderScreen(<ProctoringPage />)
    await openAsha()
    const region = await screen.findByRole('region', { name: 'Review of Asha Rao' })
    expect(await within(region).findByText('No flagged events.')).toBeInTheDocument()
    expect(within(region).getByText('Returned to the test tab.')).toBeInTheDocument()
  })

  it('saves a review, and asks for notes unless there is no issue', async () => {
    api.review.mockResolvedValue({ ...DETAIL, attempt: { ...ROW, outcome: 'escalate' } })
    renderScreen(<ProctoringPage />)
    await openAsha()
    await userEvent.click(await screen.findByRole('radio', { name: /Escalate/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Save review' }))
    expect(await screen.findByText(/Write what you saw and why/)).toBeInTheDocument()
    expect(api.review).not.toHaveBeenCalled()
    await userEvent.type(screen.getByLabelText('Notes'), 'Left the tab three times in a row.')
    await userEvent.click(screen.getByRole('button', { name: 'Save review' }))
    await waitFor(() =>
      expect(api.review).toHaveBeenCalledWith(
        'at1',
        'escalate',
        'Left the tab three times in a row.',
      ),
    )
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Review saved'))
  })

  it('filters by test, and shows exemptions for that test', async () => {
    api.exemptions.mockResolvedValue([
      {
        studentId: 's1',
        studentName: 'Asha Rao',
        studentEmail: 'a@x.edu',
        extraMinutes: 15,
        noCamera: true,
        note: null,
        createdAt: '',
      },
    ])
    renderScreen(<ProctoringPage />)
    await screen.findAllByText('Asha Rao')
    expect(screen.queryByText('Exemptions for this test')).not.toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Test'), 'as1')
    expect(await screen.findByText('Exemptions for this test')).toBeInTheDocument()
    expect(api.proctorAttempts).toHaveBeenLastCalledWith('as1')
    expect(await screen.findByText(/15 extra minutes/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Remove exemption for Asha Rao/ }))
    await waitFor(() => expect(api.removeExemption).toHaveBeenCalledWith('as1', 's1'))
  })

  it('grants an exemption with extra minutes and no camera', async () => {
    api.exempt.mockResolvedValue({})
    renderScreen(<ProctoringPage />)
    await screen.findAllByText('Asha Rao')
    await userEvent.selectOptions(screen.getByLabelText('Test'), 'as1')
    await userEvent.type(await screen.findByLabelText('Student email'), 'b@x.edu')
    await userEvent.clear(screen.getByLabelText('Extra minutes'))
    await userEvent.type(screen.getByLabelText('Extra minutes'), '20')
    await userEvent.click(screen.getByRole('switch', { name: 'No camera check' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save exemption' }))
    await waitFor(() =>
      expect(api.exempt).toHaveBeenCalledWith('as1', {
        studentEmail: 'b@x.edu',
        extraMinutes: 20,
        noCamera: true,
        note: undefined,
      }),
    )
  })
})

describe('exemptionSchema', () => {
  const ok = { studentEmail: 'a@x.edu', extraMinutes: '15', noCamera: false, note: '' }
  it('accepts whole minutes up to 180 and a valid email', () => {
    expect(exemptionSchema.safeParse(ok).success).toBe(true)
    expect(exemptionSchema.safeParse({ ...ok, extraMinutes: '181' }).success).toBe(false)
    expect(exemptionSchema.safeParse({ ...ok, extraMinutes: '1.5' }).success).toBe(false)
    expect(exemptionSchema.safeParse({ ...ok, studentEmail: 'nope' }).success).toBe(false)
  })
})
