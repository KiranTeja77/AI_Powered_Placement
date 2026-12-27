import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import { resumeApi } from '@/lib/api/resume-api'
import AnalysisPage from '../AnalysisPage'
import { makeDetail, renderWithProviders } from './support'

vi.mock('@/lib/api/resume-api', () => ({
  resumeApi: {
    analysis: vi.fn(),
    updateSkills: vi.fn(),
    skills: vi.fn(),
    deleteAnalysis: vi.fn(),
    analyses: vi.fn(),
    analyze: vi.fn(),
  },
}))

vi.mock('@/features/auth/auth-context', () => ({
  useCurrentUser: () => ({ fullName: 'Asha Verma' }),
}))

const api = vi.mocked(resumeApi)
const ID = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b'

function renderPage() {
  return renderWithProviders(<AnalysisPage />, { route: `/s/resume/${ID}`, path: '/s/resume/:id' })
}

beforeEach(() => {
  vi.resetAllMocks()
  api.analysis.mockResolvedValue(makeDetail())
  api.analyses.mockResolvedValue({ items: [], page: 0, size: 10, totalItems: 0, totalPages: 0 })
})

const openTab = (name: string) => userEvent.click(screen.getByRole('tab', { name }))
const loaded = () => screen.findByRole('tab', { name: 'Skills' })

describe('AnalysisPage results', () => {
  it('shows a loading state first', () => {
    api.analysis.mockReturnValue(new Promise(() => undefined))
    renderPage()
    expect(screen.getByRole('status', { name: 'Loading analysis' })).toBeInTheDocument()
  })

  it('shows a readiness ring with a verdict, and the breakdown behind it under Gaps', async () => {
    renderPage()
    await loaded()
    expect(
      screen.getByRole('img', { name: 'Backend Developer readiness: 31 out of 100, early stage' }),
    ).toBeInTheDocument()
    await openTab('Gaps')
    const role = await screen.findByRole('article', { name: 'Backend Developer' })
    const table = within(role).getByRole('table', { name: 'Breakdown for Backend Developer' })
    expect(within(table).getByRole('row', { name: /Core/ })).toHaveTextContent('0 of 3')
    expect(within(table).getByRole('row', { name: /Important/ })).toHaveTextContent('2 of 4')
    expect(within(table).getByRole('row', { name: /Bonus/ })).toHaveTextContent('0.5 of 1')
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(['Skills the role needs', 'Matched', 'Partial', 'Possible', 'Missing', 'Points'])
  })

  it('explains how the score is worked out', async () => {
    renderPage()
    await loaded()
    await openTab('Gaps')
    expect(await screen.findByText(/A core skill is worth 3\s+points/)).toBeInTheDocument()
  })

  it('lists each skill with its grade and the evidence highlighted', async () => {
    renderPage()
    await loaded()
    const skills = await screen.findByRole('region', { name: 'Skills in your resume' })

    const docker = within(skills)
      .getByText('Docker', { selector: 'span.font-medium' })
      .closest('li') as HTMLElement
    expect(within(docker).getByText('Applied')).toBeInTheDocument()
    expect(within(docker).getByText('2 mentions')).toBeInTheDocument()
    expect(within(docker).getByText('Docker', { selector: 'mark' })).toBeInTheDocument()

    const python = within(skills)
      .getByText('Python', { selector: 'span.font-medium' })
      .closest('li') as HTMLElement
    expect(within(python).getByText('Listed')).toBeInTheDocument()
  })

  it('groups skills by category', async () => {
    renderPage()
    const skills = await screen.findByRole('region', { name: 'Skills in your resume' })
    const headings = within(skills)
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.textContent)
    expect(headings).toEqual(['Cloud and DevOps', 'Programming languages'])
  })

  it('shows a possible match as unconfirmed, with how close it was', async () => {
    renderPage()
    const row = (await screen.findByText('Kubernetes', { selector: 'span.font-medium' })).closest(
      'li',
    ) as HTMLElement
    expect(within(row).getByText('Possible, 95% similar')).toBeInTheDocument()
    expect(within(row).getByText('Kubernets', { selector: 'mark' })).toBeInTheDocument()
    expect(within(row).getByRole('button', { name: 'Confirm Kubernetes' })).toBeInTheDocument()
    expect(screen.getByText(/2 skills found, 1 possible match to confirm/)).toBeInTheDocument()
  })

  it('shows every suggestion with its priority and reason', async () => {
    renderPage()
    await loaded()
    await openTab('Suggestions')
    expect(await screen.findByText('Learn REST API and show it in a project.')).toBeInTheDocument()
    expect(screen.getByText('High priority')).toBeInTheDocument()
    expect(screen.getByText('Low priority')).toBeInTheDocument()
    expect(screen.getAllByText('Reason:')).toHaveLength(2)
    expect(screen.getByText(/was not found in your resume/)).toBeInTheDocument()
  })

  it('lists the facts that were read from the resume', async () => {
    renderPage()
    await loaded()
    await userEvent.click(screen.getByText('What was read from your resume'))
    expect(screen.getByText('kiran@x.test')).toBeInTheDocument()
    expect(screen.getByText('8.5 out of 10')).toBeInTheDocument()
    expect(screen.getByText(/Portal App/)).toBeInTheDocument()
  })

  it('shows a clear message when the analysis does not exist or is not the student’s', async () => {
    api.analysis.mockRejectedValue(new ApiError({ status: 403, message: 'No access' }))
    renderPage()
    expect(await screen.findByText('Analysis not found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to the resume analyzer' })).toHaveAttribute(
      'href',
      '/s/resume',
    )
  })

  it('shows an error with a retry when loading fails', async () => {
    api.analysis.mockRejectedValueOnce(new ApiError({ status: 500, message: 'Server is down' }))
    renderPage()
    expect(await screen.findByText('This analysis could not be loaded')).toBeInTheDocument()
    api.analysis.mockResolvedValue(makeDetail())
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await loaded()).toBeInTheDocument()
  })
})

describe('AnalysisPage editing', () => {
  it('has no edit bar until something changes', async () => {
    renderPage()
    await loaded()
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument()
  })

  it('removes a skill, saves it, and shows the recomputed gap', async () => {
    const saved = makeDetail({
      updatedAt: '2026-11-11T06:00:00Z',
      edits: {
        confirmedSkillIds: [],
        removedSkillIds: ['python'],
        addedSkillIds: [],
        updatedAt: '2026-11-11T06:00:00Z',
      },
    })
    saved.effective.roles[0]!.score = 24.5
    saved.effective.suggestions = [
      {
        id: 'after-edit',
        kind: 'evidence',
        priority: 'medium',
        message: 'Show Docker in a project.',
        reason: 'Rebuilt after your edits.',
        skills: [],
      },
    ]
    api.updateSkills.mockResolvedValue(saved)
    renderPage()

    await userEvent.click(await screen.findByRole('button', { name: 'Remove Python' }))
    expect(screen.getByText('Removed, not saved')).toBeInTheDocument()
    expect(screen.getByText('You have unsaved changes to the skill list.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(api.updateSkills).toHaveBeenCalledTimes(1))
    expect(api.updateSkills).toHaveBeenCalledWith(ID, {
      confirmedSkillIds: [],
      removedSkillIds: ['python'],
      addedSkillIds: [],
    })

    // The page now shows the saved state and the new score.
    expect(
      await screen.findByRole('img', { name: /Backend Developer readiness: 25 out of 100/ }),
    ).toBeInTheDocument()
    expect(screen.getByText(/Recalculated with your changes/)).toBeInTheDocument()
    expect(screen.getByText('Removed by you')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reset to analyzer result' })).toBeInTheDocument()
    // Suggestions are rebuilt from the edited list, so the note about them being stale is gone.
    await openTab('Suggestions')
    expect(screen.getByText('Show Docker in a project.')).toBeInTheDocument()
    expect(screen.queryByText(/Suggestions follow the analyzer/)).not.toBeInTheDocument()
  })

  it('keeps a pending edit when the same analysis is read again with its time at another precision', async () => {
    // Right after analyzing, the page shows the answer to the analyze request and then reads the
    // analysis again. The API wrote the time with nanoseconds and the database kept microseconds, so
    // the two reads differ in text only. That must not reset what the student already changed.
    api.analysis.mockResolvedValueOnce(makeDetail({ updatedAt: '2026-11-11T05:30:00.143621190Z' }))
    api.analysis.mockResolvedValue(makeDetail({ updatedAt: '2026-11-11T05:30:00.143621Z' }))
    renderPage()
    await loaded()
    const skills = await screen.findByRole('region', { name: 'Skills in your resume' })
    await userEvent.click(within(skills).getByRole('button', { name: 'Remove Docker' }))
    expect(screen.getByText('You have unsaved changes to the skill list.')).toBeInTheDocument()

    const reads = () => api.analysis.mock.calls.filter(([id]) => id === ID).length
    window.dispatchEvent(new Event('visibilitychange'))
    await waitFor(() => expect(reads()).toBe(2))
    // Let the page take in the second answer before looking at it.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(screen.getByText('You have unsaved changes to the skill list.')).toBeInTheDocument()
  })

  it('confirms a possible match', async () => {
    api.updateSkills.mockResolvedValue(makeDetail({ updatedAt: '2026-11-11T06:05:00Z' }))
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Confirm Kubernetes' }))
    expect(screen.getByText('Confirmed, not saved')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(api.updateSkills).toHaveBeenCalled())
    expect(api.updateSkills.mock.calls[0]?.[1]).toEqual({
      confirmedSkillIds: ['kubernetes'],
      removedSkillIds: [],
      addedSkillIds: [],
    })
  })

  it('adds a skill from the skill list', async () => {
    api.skills.mockResolvedValue([
      { slug: 'typescript', name: 'TypeScript', category: 'Programming languages' },
      { slug: 'docker', name: 'Docker', category: 'Cloud and DevOps' },
    ])
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Add a skill' }))
    // Docker is already in the analysis, so only TypeScript can be added.
    expect(await screen.findByRole('option', { name: 'TypeScript' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Docker' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('option', { name: 'TypeScript' }))

    expect(screen.getByText('Added, not saved')).toBeInTheDocument()
    expect(screen.getByText(/Counts as listed: no evidence in the text/)).toBeInTheDocument()
  })

  it('undoes an edit and discards unsaved changes', async () => {
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Remove Python' }))
    await userEvent.click(screen.getByRole('button', { name: 'Undo Python' }))
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Remove Python' }))
    await userEvent.click(screen.getByRole('button', { name: 'Discard changes' }))
    expect(screen.queryByText('Removed, not saved')).not.toBeInTheDocument()
    expect(api.updateSkills).not.toHaveBeenCalled()
  })

  it('keeps the changes and explains when the analyzer is down while saving', async () => {
    api.updateSkills.mockRejectedValue(
      new ApiError({ status: 503, message: 'Resume analysis is temporarily unavailable.' }),
    )
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Remove Python' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('temporarily unavailable')
    expect(alert).toHaveTextContent('Your changes are still here')
    expect(screen.getByText('Removed, not saved')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled()
  })

  it('resets a saved analysis to the analyzer result', async () => {
    const saved = makeDetail({
      edits: {
        confirmedSkillIds: [],
        removedSkillIds: ['python'],
        addedSkillIds: [],
        updatedAt: '2026-11-11T06:00:00Z',
      },
    })
    api.analysis.mockResolvedValue(saved)
    api.updateSkills.mockResolvedValue(makeDetail({ updatedAt: '2026-11-11T07:00:00Z' }))
    renderPage()

    await userEvent.click(await screen.findByRole('button', { name: 'Reset to analyzer result' }))
    await waitFor(() => expect(api.updateSkills).toHaveBeenCalledTimes(1))
    expect(api.updateSkills).toHaveBeenCalledWith(ID, {
      confirmedSkillIds: [],
      removedSkillIds: [],
      addedSkillIds: [],
    })
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Reset to analyzer result' }),
      ).not.toBeInTheDocument(),
    )
  })
})

describe('AnalysisPage delete', () => {
  it('asks first, then deletes and returns to the resume page', async () => {
    api.deleteAnalysis.mockResolvedValue(undefined)
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Delete analysis' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete this analysis' })
    expect(dialog).toHaveTextContent('cannot be undone')
    expect(api.deleteAnalysis).not.toHaveBeenCalled()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete analysis' }))
    await waitFor(() => expect(api.deleteAnalysis).toHaveBeenCalledWith(ID))
    expect(await screen.findByText('/s/resume reached')).toBeInTheDocument()
  })

  it('does nothing when cancelled', async () => {
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Delete analysis' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(api.deleteAnalysis).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('stays open and shows the error when the delete fails', async () => {
    api.deleteAnalysis.mockRejectedValue(new ApiError({ status: 500, message: 'Server is down' }))
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Delete analysis' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete analysis' }))
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument()
  })
})

describe('an analysis made by an older analyzer', () => {
  const NEW_ID = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a99'

  it('shows no notice for a current analysis', async () => {
    renderPage()
    await loaded()
    expect(screen.queryByText(/older version of the analyzer/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Re-run analysis' })).not.toBeInTheDocument()
  })

  it('says so, and re-runs from the stored text and roles into a new analysis', async () => {
    const old = makeDetail({ outdated: true })
    api.analysis.mockImplementation(async (id: string) =>
      id === NEW_ID ? makeDetail({ id: NEW_ID }) : old,
    )
    api.analyze.mockResolvedValue(makeDetail({ id: NEW_ID }))
    const user = userEvent.setup()
    renderPage()
    await loaded()
    expect(
      screen.getByText(
        'This analysis was made with an older version of the analyzer. Re-run it to edit skills.',
      ),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Re-run analysis' }))
    await waitFor(() =>
      expect(api.analyze).toHaveBeenCalledWith({
        text: old.text,
        targetRoles: ['backend-developer'],
      }),
    )
    // the new analysis opens, and nothing was deleted
    await waitFor(() => expect(api.analysis).toHaveBeenCalledWith(NEW_ID))
    expect(api.deleteAnalysis).not.toHaveBeenCalled()
    await waitFor(() =>
      expect(screen.queryByText(/older version of the analyzer/)).not.toBeInTheDocument(),
    )
  })

  it('keeps the notice and shows why when the analyzer is unavailable', async () => {
    api.analysis.mockResolvedValue(makeDetail({ outdated: true }))
    api.analyze.mockRejectedValue(
      new ApiError({ status: 503, code: 'analysis_unavailable', message: 'x' }),
    )
    const user = userEvent.setup()
    renderPage()
    await loaded()
    await user.click(screen.getByRole('button', { name: 'Re-run analysis' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('temporarily unavailable')
    expect(screen.getByRole('button', { name: 'Re-run analysis' })).toBeEnabled()
  })

  it('locks every skill edit control with a reason, so the 409 cannot be reached', async () => {
    api.analysis.mockResolvedValue(makeDetail({ outdated: true }))
    const user = userEvent.setup({ pointerEventsCheck: 0 })
    renderPage()
    await loaded()

    for (const name of ['Confirm Kubernetes', 'Remove Python', 'Add a skill'])
      expect(screen.getByRole('button', { name })).toBeDisabled()
    // clicking a locked control changes nothing and never calls the API
    await user.click(screen.getByRole('button', { name: 'Remove Python' }))
    expect(screen.queryByText('Removed, not saved')).not.toBeInTheDocument()
    expect(api.updateSkills).not.toHaveBeenCalled()

    // the reason is on the control for keyboard and screen reader users, and on hover
    const groups = screen.getAllByRole('group', { name: 'Re-run the analysis to edit skills' })
    expect(groups.length).toBeGreaterThanOrEqual(3)
    await user.hover(groups[0]!)
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Re-run the analysis to edit skills',
    )
  })

  it('locks saving and resetting when earlier edits exist on an outdated analysis', async () => {
    const detail = makeDetail({ outdated: true })
    api.analysis.mockResolvedValue({
      ...detail,
      edits: {
        confirmedSkillIds: [],
        removedSkillIds: ['python'],
        addedSkillIds: [],
        updatedAt: '2026-11-11T06:00:00Z',
      },
    })
    renderPage()
    await loaded()
    expect(screen.getByRole('button', { name: 'Reset to analyzer result' })).toBeDisabled()
  })

  it('leaves every edit control working on a current analysis', async () => {
    renderPage()
    await loaded()
    for (const name of ['Confirm Kubernetes', 'Remove Python', 'Add a skill'])
      expect(screen.getByRole('button', { name })).toBeEnabled()
    expect(screen.queryByRole('group', { name: /Re-run the analysis/ })).not.toBeInTheDocument()
  })
})
