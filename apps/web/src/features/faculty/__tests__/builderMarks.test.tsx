import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderScreen } from '@/features/student/__tests__/testing'
import { authApi } from '@/lib/api/auth-api'
import AssessmentBuilderPage from '../assessments/AssessmentBuilderPage'
import { assessmentSchema } from '../assessments/schemas'

const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }))
vi.mock('sonner', () => ({ toast }))
vi.mock('@/lib/api/auth-api', () => ({ authApi: { departments: vi.fn() } }))

const api = vi.hoisted(() => ({
  createAssessment: vi.fn(),
  publish: vi.fn(),
  questions: vi.fn(),
}))
vi.mock('@/lib/api/assessment-api', () => ({ facultyApi: api, studentApi: {} }))

const row = (id: string, text: string, marks: number) => ({
  id,
  text,
  topic: 'DS',
  department: 'CSE',
  difficulty: 'easy',
  type: 'mcq_single',
  marks,
  status: 'approved',
  source: 'faculty',
  editable: true,
  usedIn: 0,
})

// No delay between keystrokes: this form has many fields, and the default pause makes the test
// slow enough to time out when the machine is busy.
const user = userEvent.setup({ delay: null })

beforeEach(() => {
  toast.mockClear()
  toast.success.mockClear()
  api.createAssessment.mockReset().mockResolvedValue({ id: 'new1', published: false })
  api.publish.mockReset().mockResolvedValue({ id: 'new1', published: true })
  api.questions.mockReset().mockResolvedValue({
    items: [row('q1', 'Question one', 2), row('q2', 'Question two', 3)],
    page: 0,
    size: 100,
    totalItems: 2,
    totalPages: 1,
  })
  vi.mocked(authApi.departments).mockResolvedValue([
    { id: 'd1', code: 'CSE', name: 'Computer Science' },
  ])
})

const base = {
  title: 'Placement mock 1',
  track: 'technical',
  departmentId: 'd1',
  durationMinutes: '60',
  totalMarks: '5',
  startsAt: '2026-12-01T10:00',
  endsAt: '2026-12-01T12:00',
  sections: [{ id: 's1', name: 'Aptitude' }],
  questions: [
    { id: 'q1', text: 'Question one', sectionId: 's1', marks: 2 },
    { id: 'q2', text: 'Question two', sectionId: 's1', marks: 3 },
  ],
  fullScreenRequired: true,
  tabSwitchLogging: true,
  cameraRequired: false,
  microphoneRequired: false,
  warningThreshold: '3',
  maxAttempts: '1',
}

describe('assessment total marks', () => {
  it('must equal the picked questions when there are any', () => {
    expect(assessmentSchema.safeParse(base).success).toBe(true)
    const wrong = assessmentSchema.safeParse({ ...base, totalMarks: '10' })
    expect(wrong.success).toBe(false)
    if (!wrong.success) {
      expect(wrong.error.issues[0]?.path).toEqual(['totalMarks'])
      expect(wrong.error.issues[0]?.message).toBe(
        'Total marks is 10, but the picked questions add up to 5. Change the total or the questions.',
      )
    }
  })

  it('is not checked when no question is picked', () => {
    expect(assessmentSchema.safeParse({ ...base, questions: [], totalMarks: '100' }).success).toBe(
      true,
    )
  })
})

describe('builder with picked questions', () => {
  it('blocks Publish when the total does not match, and says why', async () => {
    renderScreen(<AssessmentBuilderPage />)
    await user.type(screen.getByLabelText('Title'), 'Placement mock 1')
    await user.click(screen.getByRole('combobox', { name: 'Department' }))
    await user.click(await screen.findByRole('option', { name: /CSE/ }))
    await user.type(screen.getByLabelText('Window opens'), '2026-12-01T10:00')
    await user.type(screen.getByLabelText('Window closes'), '2026-12-01T12:00')
    await user.type(screen.getByLabelText('Section 1 name'), 'Aptitude')

    await user.click(screen.getByRole('checkbox', { name: /Question one/ }))
    await user.click(screen.getByRole('checkbox', { name: /Question two/ }))
    await user.click(screen.getByRole('button', { name: 'Add selected' }))
    // Picking questions fills in the total; type a wrong one to prove the check.
    const wrongTotal = screen.getByLabelText('Total marks')
    await user.clear(wrongTotal)
    await user.type(wrongTotal, '10')

    await user.click(screen.getByRole('button', { name: 'Publish' }))
    expect(
      await screen.findByText(/Total marks is 10, but the picked questions add up to 5/),
    ).toBeInTheDocument()
    expect(api.createAssessment).not.toHaveBeenCalled()

    // Correct the total and it goes through.
    const total = screen.getByLabelText('Total marks')
    await user.clear(total)
    await user.type(total, '5')
    await user.click(screen.getByRole('button', { name: 'Publish' }))
    await waitFor(() => expect(api.publish).toHaveBeenCalledWith('new1'))
    expect(api.createAssessment).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Placement mock 1', departmentId: 'd1', totalMarks: 5 }),
    )
  })
})
