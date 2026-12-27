import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resumeApi } from '@/lib/api/resume-api'
import type { BestFitRole, RoleDefinition } from '@/lib/api/resume-types'
import { RolePicker } from '../RolePicker'
import { BestFitSection } from '../report/BestFitSection'
import { bestFitLines, weakestChosen, type ChosenRole } from '../report/bestFit'
import { groupRoles } from '../roleGroups'
import { makeDetail, renderWithProviders, ROLES } from './support'

vi.mock('@/lib/api/resume-api', () => ({
  resumeApi: { roles: vi.fn(), careerInterests: vi.fn(), saveCareerInterests: vi.fn() },
}))

const PEOPLE: BestFitRole = {
  roleId: 'people-operations-hr-associate',
  name: 'People Operations / HR Associate',
  group: 'non_technical',
  score: 68.4,
  matchedCore: [
    { skillId: 'recruitment', name: 'Recruitment', status: 'matched' },
    { skillId: 'onboarding', name: 'Onboarding', status: 'partial' },
  ],
  coreTotal: 6,
  mainMissing: { skillId: 'payroll', name: 'Payroll', status: 'missing' },
  categoryMatch: 'Human Resources',
}
const BACKEND: BestFitRole = {
  roleId: 'backend-developer',
  name: 'Backend Developer',
  group: 'technical',
  score: 22.1,
  matchedCore: [],
  coreTotal: 6,
  mainMissing: { skillId: 'rest-api', name: 'REST API', status: 'missing' },
  categoryMatch: null,
}

const chosen = (score: number, group: ChosenRole['group'] = 'technical'): ChosenRole => ({
  roleId: 'backend-developer',
  name: 'Backend Developer',
  score,
  group,
})

const NON_TECH_ROLE: RoleDefinition = {
  slug: 'people-operations-hr-associate',
  name: 'People Operations / HR Associate',
  summary: 'Looks after hiring, onboarding and employee records.',
  group: 'non_technical',
  branches: ['CSE', 'ECE'],
  skills: [],
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(resumeApi.roles).mockResolvedValue([
    ...ROLES.map((r) => ({ ...r, group: 'technical' as const })),
    NON_TECH_ROLE,
  ])
  vi.mocked(resumeApi.careerInterests).mockResolvedValue({ roleSlugs: [] })
  vi.mocked(resumeApi.saveCareerInterests).mockImplementation((slugs) =>
    Promise.resolve({ roleSlugs: slugs }),
  )
})

describe('bestFitLines', () => {
  it('names the best fit, and says nothing more when no role was chosen', () => {
    expect(bestFitLines(PEOPLE, [])).toEqual([
      'Your resume fits People Operations / HR Associate best (68%).',
    ])
  })

  it('says the chosen technical roles show few of their skills when the best fit is non-technical', () => {
    expect(bestFitLines(PEOPLE, [chosen(22)])).toEqual([
      'Your resume fits People Operations / HR Associate best (68%).',
      'Your chosen roles are technical, and your resume shows few of the skills they ask for.',
    ])
  })

  it('changes the wording when the chosen roles are not so weak', () => {
    expect(bestFitLines(PEOPLE, [chosen(50)])[1]).toBe(
      'Your chosen roles are technical, and your resume shows more of the skills People Operations / HR Associate asks for.',
    )
  })

  it('adds no second line when a chosen role is of the same kind, is stronger, or has an unknown group', () => {
    expect(bestFitLines(PEOPLE, [chosen(22), chosen(40, 'non_technical')])).toHaveLength(1)
    expect(bestFitLines(PEOPLE, [chosen(90)])).toHaveLength(1)
    expect(bestFitLines(PEOPLE, [{ ...chosen(22), group: undefined }])).toHaveLength(1)
    expect(bestFitLines(BACKEND, [chosen(22)])).toHaveLength(1)
  })

  it('finds the weakest chosen role', () => {
    expect(weakestChosen([])).toBeNull()
    expect(weakestChosen([chosen(40), chosen(12)])?.score).toBe(12)
  })
})

describe('groupRoles', () => {
  it('lists technical roles first, then non-technical, treating a missing group as technical', () => {
    const groups = groupRoles([NON_TECH_ROLE, ...ROLES])
    expect(groups.map((g) => g.label)).toEqual(['Technical', 'Non-technical'])
    expect(groups[0]!.roles).toHaveLength(ROLES.length)
    expect(groupRoles(ROLES).map((g) => g.label)).toEqual(['Technical'])
  })
})

describe('BestFitSection', () => {
  const withFit = (bestFit: BestFitRole[] | undefined, targets = ROLES.slice(0, 1)) =>
    makeDetail({
      targetRoles: targets.map((r) => ({ slug: r.slug, name: r.name })),
      result: { ...makeDetail().result, bestFit },
      effective: { ...makeDetail().effective, bestFit },
    })

  it('shows the best fit in words, then each role with its score, core skills and main gap', async () => {
    renderWithProviders(<BestFitSection detail={withFit([PEOPLE, BACKEND])} />)
    expect(
      await screen.findByText('Your resume fits People Operations / HR Associate best (68%).'),
    ).toBeInTheDocument()
    expect(await screen.findByText(/Your chosen roles are technical/)).toBeInTheDocument()
    expect(
      screen.getByText('Weakest of your chosen roles: Backend Developer (31%).'),
    ).toBeInTheDocument()

    const list = screen.getByRole('list', { name: 'Best-fit roles' })
    const people = within(list).getAllByRole('listitem')[0]!
    expect(within(people).getByText('Non-technical')).toBeInTheDocument()
    expect(within(people).getByText('2 of 6')).toBeInTheDocument()
    expect(within(people).getByText('Recruitment')).toBeInTheDocument()
    expect(within(people).getByText('Payroll')).toBeInTheDocument()
    expect(
      within(people).getByText(/also reads this resume as Human Resources/),
    ).toBeInTheDocument()
    expect(
      within(people).getByRole('img', {
        name: /People Operations \/ HR Associate, best-fit readiness: 68/,
      }),
    ).toBeInTheDocument()
  })

  it('adds a role to the interests that are already saved', async () => {
    vi.mocked(resumeApi.careerInterests).mockResolvedValue({ roleSlugs: ['data-analyst'] })
    renderWithProviders(<BestFitSection detail={withFit([PEOPLE])} />)
    const add = await screen.findByRole('button', {
      name: 'Add People Operations / HR Associate to my interests',
    })
    await waitFor(() => expect(add).toBeEnabled())
    await userEvent.click(add)
    await waitFor(() =>
      expect(resumeApi.saveCareerInterests).toHaveBeenCalledWith([
        'data-analyst',
        'people-operations-hr-associate',
      ]),
    )
  })

  it('marks a role that is already an interest and does not let it be added again', async () => {
    vi.mocked(resumeApi.careerInterests).mockResolvedValue({
      roleSlugs: ['people-operations-hr-associate'],
    })
    renderWithProviders(<BestFitSection detail={withFit([PEOPLE])} />)
    const done = await screen.findByRole('button', {
      name: 'People Operations / HR Associate is in your interests',
    })
    expect(done).toBeDisabled()
  })

  it('says so when an analysis has no best-fit list, and when no role fits', async () => {
    const { unmount } = renderWithProviders(<BestFitSection detail={withFit(undefined)} />)
    expect(await screen.findByText('No best-fit list for this analysis')).toBeInTheDocument()
    unmount()
    renderWithProviders(<BestFitSection detail={withFit([])} />)
    expect(await screen.findByText('No role fits yet')).toBeInTheDocument()
  })
})

describe('RolePicker', () => {
  it('lists the roles under Technical and Non-technical headings', async () => {
    renderWithProviders(
      <RolePicker
        id="roles"
        roles={[...ROLES, NON_TECH_ROLE]}
        loading={false}
        failed={false}
        onRetry={() => undefined}
        value={[]}
        onChange={() => undefined}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: /All roles/ }))
    const technical = await screen.findByRole('group', { name: 'Technical' })
    const nonTechnical = screen.getByRole('group', { name: 'Non-technical' })
    expect(within(technical).getByText('Backend Developer')).toBeInTheDocument()
    expect(within(nonTechnical).getByText('People Operations / HR Associate')).toBeInTheDocument()
    expect(
      within(technical).queryByText('People Operations / HR Associate'),
    ).not.toBeInTheDocument()
  })
})
