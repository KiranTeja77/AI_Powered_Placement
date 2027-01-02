import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import type { Recommendation, Roadmap, RoadmapTask, RoadmapWeek } from '@/lib/api/roadmap-types'
import { PlanView } from '../roadmap/PlanView'
import { RecommendationsCard } from '../roadmap/RecommendationsCard'
import RoadmapPage from '../roadmap/RoadmapPage'
import { SetupForm } from '../roadmap/SetupForm'
import { renderScreen } from './testing'

const api = vi.hoisted(() => ({
  get: vi.fn(),
  setup: vi.fn(),
  replan: vi.fn(),
  tick: vi.fn(),
  recommendations: vi.fn(),
  notes: vi.fn(),
}))
vi.mock('@/lib/api/roadmap-api', () => ({ roadmapApi: api }))
const toast = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }))
vi.mock('sonner', () => ({ toast }))

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset()
  toast.success.mockClear()
  toast.error.mockClear()
})

function task(over: Partial<RoadmapTask> = {}): RoadmapTask {
  return {
    id: 't1',
    kind: 'learn',
    ref: 'data-structures',
    title: 'Learn Data Structures (part 1 of 2)',
    reason: 'Core skill for Backend Developer, missing from your resume',
    priority: 'high',
    minutes: 150,
    links: [
      { title: 'freeCodeCamp course', url: 'https://www.freecodecamp.org/', internal: false },
    ],
    status: 'planned',
    doneBy: null,
    doneAt: null,
    movedFrom: null,
    ...over,
  }
}

function week(over: Partial<RoadmapWeek> = {}): RoadmapWeek {
  return {
    week: 1,
    startsOn: '2027-01-04',
    current: true,
    plannedMinutes: 240,
    doneMinutes: 90,
    taskCount: 2,
    doneCount: 1,
    tasks: [
      task(),
      task({
        id: 't2',
        kind: 'practice',
        ref: 'p-1',
        title: 'Solve: Two Sum',
        reason: 'Practice for Data Structures',
        priority: 'medium',
        minutes: 90,
        links: [],
        status: 'done',
        doneBy: 'auto',
      }),
    ],
    ...over,
  }
}

function roadmap(over: Partial<Roadmap> = {}): Roadmap {
  return {
    configured: true,
    settings: {
      weeklyHours: 6,
      targetDate: '2027-03-01',
      startsOn: '2027-01-04',
      currentWeek: 1,
      totalWeeks: 8,
    },
    weeks: [week()],
    doneCount: 1,
    taskCount: 2,
    unscheduled: 0,
    outdated: false,
    notes: null,
    notesAvailable: false,
    notesLeftToday: 20,
    ...over,
  }
}

describe('SetupForm', () => {
  it('refuses hours outside 2 to 40 without calling the API', async () => {
    renderScreen(<SetupForm />)
    const hours = screen.getByLabelText(/Hours you can spare/)
    await userEvent.clear(hours)
    await userEvent.type(hours, '1')
    await userEvent.click(screen.getByRole('button', { name: 'Build my plan' }))
    expect(await screen.findByText('Plan at least 2 hours a week')).toBeInTheDocument()
    expect(api.setup).not.toHaveBeenCalled()
  })

  it('sends the hours, and leaves the date out when it is empty', async () => {
    api.setup.mockResolvedValue(roadmap())
    renderScreen(<SetupForm />)
    await userEvent.click(screen.getByRole('button', { name: 'Build my plan' }))
    await waitFor(() => expect(api.setup).toHaveBeenCalled())
    expect(api.setup.mock.calls[0]?.[0]).toEqual({ weeklyHours: 6, targetDate: undefined })
  })

  it('sends the target date when one is chosen', async () => {
    api.setup.mockResolvedValue(roadmap())
    renderScreen(<SetupForm />)
    await userEvent.type(screen.getByLabelText(/Target date/), '2027-03-01')
    await userEvent.click(screen.getByRole('button', { name: 'Build my plan' }))
    await waitFor(() => expect(api.setup).toHaveBeenCalled())
    expect(api.setup.mock.calls[0]?.[0]).toEqual({ weeklyHours: 6, targetDate: '2027-03-01' })
  })

  it('sends the student to the analyzer when there is no analysis yet', async () => {
    api.setup.mockRejectedValue(
      new ApiError({ status: 400, message: 'Analyze first', fieldErrors: { analysis: 'needed' } }),
    )
    renderScreen(<SetupForm />)
    await userEvent.click(screen.getByRole('button', { name: 'Build my plan' }))
    expect(await screen.findByRole('link', { name: 'Analyze your resume' })).toHaveAttribute(
      'href',
      '/s/resume',
    )
  })

  it('shows a date problem on the date field', async () => {
    api.setup.mockRejectedValue(
      new ApiError({
        status: 400,
        message: 'Invalid',
        fieldErrors: { targetDate: 'Pick a date at least 7 days ahead' },
      }),
    )
    renderScreen(<SetupForm />)
    await userEvent.click(screen.getByRole('button', { name: 'Build my plan' }))
    expect(await screen.findByText('Pick a date at least 7 days ahead')).toBeInTheDocument()
  })
})

describe('PlanView', () => {
  it('shows progress, each task with its reason, and planned against done', () => {
    renderScreen(<PlanView roadmap={roadmap()} showNotes={false} />)
    // the all-plan card and the this-week card both read 1 of 2 here
    expect(screen.getAllByText('1 of 2')).toHaveLength(2)
    expect(screen.getByText('Week 1, this week')).toBeInTheDocument()
    expect(screen.getByText(/Core skill for Backend Developer/)).toBeInTheDocument()
    expect(screen.getByText('High priority')).toBeInTheDocument()
    expect(screen.getByText(/1 of 2 done, 1 h 30 min of 4 h/)).toBeInTheDocument()
    const link = screen.getByRole('link', { name: /freeCodeCamp course/ })
    expect(link).toHaveAttribute('href', 'https://www.freecodecamp.org/')
    expect(link).toHaveAttribute('target', '_blank')
  })

  it('ticks a task by hand', async () => {
    api.tick.mockResolvedValue(roadmap())
    renderScreen(<PlanView roadmap={roadmap()} showNotes={false} />)
    await userEvent.click(screen.getByRole('checkbox', { name: /Learn Data Structures/ }))
    await waitFor(() => expect(api.tick).toHaveBeenCalled())
    expect(api.tick.mock.calls[0]).toEqual(['t1', true])
  })

  it('locks a task that was done from the student\u2019s own activity', () => {
    renderScreen(<PlanView roadmap={roadmap()} showNotes={false} />)
    expect(screen.getByRole('checkbox', { name: /Solve: Two Sum/ })).toBeDisabled()
    expect(screen.getByText('Done from your activity')).toBeInTheDocument()
  })

  it('links a practice task to its problem', () => {
    renderScreen(<PlanView roadmap={roadmap()} showNotes={false} />)
    expect(screen.getAllByRole('link', { name: 'Open' })[0]).toHaveAttribute(
      'href',
      '/s/practice/coding/p-1',
    )
  })

  it('says where a missed task came from', () => {
    const moved = week({ tasks: [task({ movedFrom: 1 })] })
    renderScreen(<PlanView roadmap={roadmap({ weeks: [moved] })} showNotes={false} />)
    expect(screen.getByText('Moved from week 1')).toBeInTheDocument()
  })

  it('re-plans on request', async () => {
    api.replan.mockResolvedValue(roadmap())
    renderScreen(<PlanView roadmap={roadmap()} showNotes={false} />)
    await userEvent.click(screen.getByRole('button', { name: /Re-plan/ }))
    await waitFor(() => expect(api.replan).toHaveBeenCalled())
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('The plan was updated'))
  })

  it('says when a newer analysis exists and when tasks do not fit', () => {
    renderScreen(
      <PlanView roadmap={roadmap({ outdated: true, unscheduled: 3 })} showNotes={false} />,
    )
    expect(screen.getByText(/newer resume analysis/)).toBeInTheDocument()
    expect(screen.getByText(/3 tasks do not fit before your target date/)).toBeInTheDocument()
  })

  it('shows AI notes only when both the flag and the model allow them', () => {
    const { unmount } = renderScreen(
      <PlanView roadmap={roadmap({ notesAvailable: true })} showNotes={false} />,
    )
    expect(screen.queryByText('AI notes on your plan')).not.toBeInTheDocument()
    unmount()
    const off = renderScreen(<PlanView roadmap={roadmap()} showNotes />)
    expect(screen.queryByText('AI notes on your plan')).not.toBeInTheDocument()
    off.unmount()
    renderScreen(<PlanView roadmap={roadmap({ notesAvailable: true })} showNotes />)
    expect(screen.getByText('AI notes on your plan')).toBeInTheDocument()
    expect(screen.getByText(/Generated by AI \(Gemini\) from your plan only/)).toBeInTheDocument()
  })

  it('shows saved notes, and a tip under its week', () => {
    const notes = {
      summary: 'Start with data structures.',
      weekTips: [{ week: 1, tip: 'Finish part 1 before practising.' }],
      dropped: 2,
      at: null,
    }
    renderScreen(<PlanView roadmap={roadmap({ notesAvailable: true, notes })} showNotes />)
    expect(screen.getByText('Start with data structures.')).toBeInTheDocument()
    expect(screen.getByText(/Finish part 1 before practising/)).toBeInTheDocument()
    expect(screen.getByText(/2 suggested pieces were removed/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Refresh notes' })).toBeInTheDocument()
  })

  it('asks for notes and explains a busy provider without an error page', async () => {
    api.notes.mockResolvedValue({
      status: 'rate_limited',
      view: roadmap({ notesAvailable: true, notesLeftToday: 20 }),
    })
    renderScreen(<PlanView roadmap={roadmap({ notesAvailable: true })} showNotes />)
    await userEvent.click(screen.getByRole('button', { name: 'Write notes' }))
    expect(await screen.findByText(/AI service is busy/)).toBeInTheDocument()
  })

  it('disables notes when the daily limit is used up', () => {
    renderScreen(
      <PlanView roadmap={roadmap({ notesAvailable: true, notesLeftToday: 0 })} showNotes />,
    )
    expect(screen.getByRole('button', { name: 'Write notes' })).toBeDisabled()
    expect(screen.getByText(/0 AI requests left today/)).toBeInTheDocument()
  })
})

const NEXT: Recommendation[] = [
  {
    taskId: 't1',
    kind: 'learn',
    title: 'Learn Data Structures (part 1 of 2)',
    reason: 'Core skill for Backend Developer, missing from your resume',
    priority: 'high',
    minutes: 150,
    week: 1,
    overdue: false,
    to: '/s/roadmap',
  },
  {
    taskId: 't2',
    kind: 'practice',
    title: 'Solve: Two Sum',
    reason: 'Practice for Data Structures',
    priority: 'medium',
    minutes: 30,
    week: 1,
    overdue: true,
    to: '/s/practice/coding/p-1',
  },
]

describe('RecommendationsCard', () => {
  it('lists the next tasks, each with its reason and where to do it', async () => {
    api.recommendations.mockResolvedValue(NEXT)
    renderScreen(<RecommendationsCard />)
    expect(await screen.findByRole('link', { name: 'Solve: Two Sum' })).toHaveAttribute(
      'href',
      '/s/practice/coding/p-1',
    )
    expect(screen.getByText(/missing from your resume/)).toBeInTheDocument()
    expect(screen.getByText('From week 1')).toBeInTheDocument()
  })

  it('has an empty state that leads to the setup', async () => {
    api.recommendations.mockResolvedValue([])
    renderScreen(<RecommendationsCard />)
    expect(await screen.findByText('No next steps yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Set up your roadmap' })).toHaveAttribute(
      'href',
      '/s/roadmap',
    )
  })

  it('has a loading state and an error state with a retry', async () => {
    api.recommendations.mockRejectedValue(new ApiError({ status: 500, message: 'Failed' }))
    renderScreen(<RecommendationsCard />)
    expect(screen.getByRole('status', { name: 'Loading next steps' })).toBeInTheDocument()
    expect(await screen.findByText('Next steps could not be loaded')).toBeInTheDocument()
    api.recommendations.mockResolvedValue(NEXT)
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Solve: Two Sum')).toBeInTheDocument()
  })
})

describe('RoadmapPage', () => {
  it('asks for the hours when there is no plan yet', async () => {
    api.get.mockResolvedValue(roadmap({ configured: false, settings: null, weeks: [] }))
    renderScreen(<RoadmapPage />)
    expect(screen.getByRole('status', { name: 'Loading plan' })).toBeInTheDocument()
    expect(await screen.findByText('No plan yet')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Build my plan' })).toBeInTheDocument()
  })

  it('shows the plan once it exists', async () => {
    api.get.mockResolvedValue(roadmap())
    renderScreen(<RoadmapPage />)
    expect(await screen.findByText('Week 1, this week')).toBeInTheDocument()
  })

  it('has an error state with a retry', async () => {
    api.get.mockRejectedValueOnce(new ApiError({ status: 500, message: 'Failed' }))
    renderScreen(<RoadmapPage />)
    expect(await screen.findByText('Your plan could not be loaded')).toBeInTheDocument()
    api.get.mockResolvedValue(roadmap())
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Week 1, this week')).toBeInTheDocument()
  })
})
