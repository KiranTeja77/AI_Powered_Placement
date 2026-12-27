import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderScreen, TEST_USER } from '@/features/student/__tests__/testing'
import { ApiError } from '@/lib/api/errors'
import { featureApi } from '@/lib/api/feature-api'
import type { AdminFeature, FeatureHistoryEntry, FeaturePreset } from '@/lib/api/feature-types'
import { describe as describeEntry } from '../history'
import { enabledDescendants, groupByModule, missingDependencies } from '../cascade'
import FeaturesPage from '../FeaturesPage'

const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn() }))
vi.mock('sonner', () => ({ toast }))
vi.mock('@/lib/api/feature-api', () => ({
  featureApi: {
    list: vi.fn(),
    update: vi.fn(),
    history: vi.fn(),
    presets: vi.fn(),
    createPreset: vi.fn(),
    deletePreset: vi.fn(),
    previewPreset: vi.fn(),
    applyPreset: vi.fn(),
    mine: vi.fn(),
  },
}))

const api = vi.mocked(featureApi)
const admin = { ...TEST_USER, role: 'ADMIN' as const, fullName: 'Admin User' }

const flag = (key: string, name: string, over: Partial<AdminFeature> = {}): AdminFeature => ({
  key,
  name,
  description: `${name} description`,
  module: 'Assessments',
  enabled: false,
  allowedRoles: [],
  dependsOn: [],
  dependents: [],
  updatedAt: '2026-12-20T10:00:00Z',
  ...over,
})

const FLAGS: AdminFeature[] = [
  flag('assessments.question_bank', 'Question bank', {
    enabled: true,
    allowedRoles: ['FACULTY'],
    dependents: ['assessments.mock_tests'],
  }),
  flag('assessments.mock_tests', 'Mock tests', {
    enabled: true,
    dependsOn: ['assessments.question_bank'],
    dependents: ['assessments.results', 'proctoring.monitoring'],
  }),
  flag('assessments.results', 'Results and progress', {
    enabled: true,
    dependsOn: ['assessments.mock_tests'],
  }),
  flag('proctoring.monitoring', 'Proctoring', {
    module: 'Proctoring',
    enabled: true,
    dependsOn: ['assessments.mock_tests'],
  }),
  flag('coding.practice', 'Coding practice', { module: 'Coding' }),
  flag('coding.in_assessments', 'Coding questions in tests', {
    module: 'Coding',
    dependsOn: ['coding.practice', 'assessments.mock_tests'],
  }),
]

const PRESET: FeaturePreset = {
  id: 'p1',
  name: 'Review 1',
  description: 'First review',
  enabledCount: 2,
  totalCount: 6,
  createdAt: '2026-12-20T10:00:00Z',
}

const TOGGLED: FeatureHistoryEntry = {
  id: 'h1',
  at: '2026-12-20T10:00:00Z',
  actor: 'admin@college.edu',
  action: 'feature.toggled',
  target: 'assessments.mock_tests',
  targetName: 'Mock tests',
  details: { from: false, to: true },
}

const APPLIED: FeatureHistoryEntry = {
  id: 'h2',
  at: '2026-12-20T09:00:00Z',
  actor: 'admin@college.edu',
  action: 'feature.preset_applied',
  target: 'Review 1',
  targetName: 'Review 1',
  details: {},
}

const HISTORY: FeatureHistoryEntry[] = [TOGGLED, APPLIED]

beforeEach(() => {
  vi.clearAllMocks()
  api.list.mockResolvedValue(FLAGS)
  api.presets.mockResolvedValue([PRESET])
  api.history.mockResolvedValue(HISTORY)
  api.mine.mockResolvedValue({ enabled: [] })
})

const open = () => renderScreen(<FeaturesPage />, { user: admin })
const toggleFor = (name: string) => screen.findByRole('switch', { name: new RegExp(`^${name}:`) })

describe('the cascade helpers', () => {
  it('finds every enabled flag that relies on a flag, however indirectly', () => {
    expect(enabledDescendants(FLAGS, 'assessments.question_bank').map((f) => f.key)).toEqual([
      'assessments.mock_tests',
      'assessments.results',
      'proctoring.monitoring',
    ])
    expect(enabledDescendants(FLAGS, 'assessments.results')).toEqual([])
  })

  it('does not count flags that are already off', () => {
    expect(enabledDescendants(FLAGS, 'coding.practice')).toEqual([])
  })

  it('lists the dependencies that are off', () => {
    const inTests = FLAGS.find((f) => f.key === 'coding.in_assessments') as AdminFeature
    expect(missingDependencies(FLAGS, inTests).map((f) => f.key)).toEqual(['coding.practice'])
  })

  it('groups by module in the order sent', () => {
    expect(groupByModule(FLAGS).map(([m, list]) => [m, list.length])).toEqual([
      ['Assessments', 3],
      ['Proctoring', 1],
      ['Coding', 2],
    ])
  })

  it('describes audit entries in plain words', () => {
    expect(describeEntry(TOGGLED)).toBe('turned on Mock tests')
    expect(describeEntry(APPLIED)).toBe('applied the preset Review 1')
  })
})

describe('the flag list', () => {
  it('groups flags by module with how many are on, and shows roles and dependencies', async () => {
    open()
    expect(await screen.findByRole('region', { name: 'Assessments' })).toHaveTextContent(
      '3 of 3 on',
    )
    expect(screen.getByRole('region', { name: 'Coding' })).toHaveTextContent('0 of 2 on')
    expect(screen.getByText('For: Faculty')).toBeInTheDocument()
    expect(screen.getByText('Needs Coding practice, Mock tests')).toBeInTheDocument()
    expect(await screen.findByText(/4 of 6 features are on/)).toBeInTheDocument()
  })

  it('filters by search and can clear the filter', async () => {
    const user = userEvent.setup()
    open()
    await screen.findByRole('region', { name: 'Assessments' })
    await user.type(screen.getByRole('textbox', { name: 'Search features' }), 'coding')
    expect(screen.queryByRole('region', { name: 'Assessments' })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Coding' })).toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: 'Search features' }), ' zzz')
    expect(await screen.findByText('No features match')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(await screen.findByRole('region', { name: 'Assessments' })).toBeInTheDocument()
  })

  it('locks a switch while something it needs is off, and says what to turn on', async () => {
    open()
    const locked = await toggleFor('Coding questions in tests')
    expect(locked).toBeDisabled()
    expect(screen.getByText('Turn on Coding practice first.')).toBeInTheDocument()
    expect(await toggleFor('Coding practice')).toBeEnabled()
  })

  it('turns a feature with nothing relying on it off straight away', async () => {
    const user = userEvent.setup()
    api.update.mockResolvedValue({
      changes: [
        { key: 'assessments.results', name: 'Results and progress', from: true, to: false },
      ],
      features: FLAGS,
    })
    open()
    await user.click(await toggleFor('Results and progress'))
    await waitFor(() =>
      expect(api.update).toHaveBeenCalledWith('assessments.results', {
        enabled: false,
        confirmCascade: false,
      }),
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('turns a feature on', async () => {
    const user = userEvent.setup()
    api.update.mockResolvedValue({ changes: [], features: FLAGS })
    open()
    await user.click(await toggleFor('Coding practice'))
    await waitFor(() =>
      expect(api.update).toHaveBeenCalledWith('coding.practice', {
        enabled: true,
        confirmCascade: false,
      }),
    )
  })

  it('asks first when turning a parent off, naming everything that goes with it', async () => {
    const user = userEvent.setup()
    api.update.mockResolvedValue({ changes: [], features: FLAGS })
    open()
    await user.click(await toggleFor('Mock tests'))
    const dialog = await screen.findByRole('dialog', { name: 'Turn off Mock tests?' })
    expect(within(dialog).getByText('Results and progress')).toBeInTheDocument()
    expect(within(dialog).getByText('Proctoring')).toBeInTheDocument()
    expect(api.update).not.toHaveBeenCalled()

    await user.click(within(dialog).getByRole('button', { name: 'Turn off 3 features' }))
    await waitFor(() =>
      expect(api.update).toHaveBeenCalledWith('assessments.mock_tests', {
        enabled: false,
        confirmCascade: true,
      }),
    )
  })

  it('does nothing when the confirmation is cancelled', async () => {
    const user = userEvent.setup()
    open()
    await user.click(await toggleFor('Mock tests'))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(api.update).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('shows the server message when a change is refused', async () => {
    const user = userEvent.setup()
    api.update.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'dependency_off',
        message: 'Turn on Question bank first.',
      }),
    )
    open()
    await user.click(await toggleFor('Coding practice'))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Turn on Question bank first.'))
  })

  it('shows an error state with a retry when the flags cannot be loaded', async () => {
    api.list.mockRejectedValueOnce(new ApiError({ status: 500, message: 'x' }))
    const user = userEvent.setup()
    open()
    expect(await screen.findByText('The features could not be loaded')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('region', { name: 'Assessments' })).toBeInTheDocument()
  })
})

describe('presets', () => {
  it('lists presets with how many features each turns on', async () => {
    open()
    expect(await screen.findByText('2 of 6 on, First review')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Apply Review 1' })).toBeInTheDocument()
  })

  it('shows an empty state when there are no presets', async () => {
    api.presets.mockResolvedValue([])
    open()
    expect(await screen.findByText('No presets yet')).toBeInTheDocument()
  })

  it('previews what a preset changes before applying it', async () => {
    const user = userEvent.setup()
    api.previewPreset.mockResolvedValue({
      preset: PRESET,
      changes: [
        { key: 'coding.practice', name: 'Coding practice', from: false, to: true },
        { key: 'assessments.results', name: 'Results and progress', from: true, to: false },
      ],
      adjusted: [],
    })
    api.applyPreset.mockResolvedValue({
      preset: PRESET,
      changes: [
        { key: 'coding.practice', name: 'Coding practice', from: false, to: true },
        { key: 'assessments.results', name: 'Results and progress', from: true, to: false },
      ],
      features: FLAGS,
    })
    open()
    await user.click(await screen.findByRole('button', { name: 'Apply Review 1' }))
    const dialog = await screen.findByRole('dialog', { name: 'Apply Review 1?' })
    expect(await within(dialog).findByText('Off to on')).toBeInTheDocument()
    expect(within(dialog).getByText('On to off')).toBeInTheDocument()
    expect(api.applyPreset).not.toHaveBeenCalled()

    await user.click(within(dialog).getByRole('button', { name: 'Apply preset' }))
    await waitFor(() => expect(api.applyPreset).toHaveBeenCalledWith('p1'))
  })

  it('says so, and offers no apply, when the preset matches the current state', async () => {
    const user = userEvent.setup()
    api.previewPreset.mockResolvedValue({ preset: PRESET, changes: [], adjusted: [] })
    open()
    await user.click(await screen.findByRole('button', { name: 'Apply Review 1' }))
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText(/Nothing changes/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Apply preset' })).toBeDisabled()
  })

  it('saves the current state under a name', async () => {
    const user = userEvent.setup()
    api.createPreset.mockResolvedValue({ ...PRESET, id: 'p2', name: 'Review 2' })
    open()
    await user.click(await screen.findByRole('button', { name: 'Save current state' }))
    const dialog = await screen.findByRole('dialog', { name: 'Save as a preset' })
    await user.click(within(dialog).getByRole('button', { name: 'Save preset' }))
    expect(await within(dialog).findByText('Enter a name')).toBeInTheDocument()
    expect(api.createPreset).not.toHaveBeenCalled()

    await user.type(within(dialog).getByLabelText('Name'), 'Review 2')
    await user.click(within(dialog).getByRole('button', { name: 'Save preset' }))
    await waitFor(() =>
      expect(api.createPreset).toHaveBeenCalledWith({ name: 'Review 2', description: '' }),
    )
  })

  it('shows a taken name as a field error', async () => {
    const user = userEvent.setup()
    api.createPreset.mockRejectedValue(
      new ApiError({
        status: 409,
        message: 'taken',
        fieldErrors: { name: 'A preset with this name already exists.' },
      }),
    )
    open()
    await user.click(await screen.findByRole('button', { name: 'Save current state' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Name'), 'Review 1')
    await user.click(within(dialog).getByRole('button', { name: 'Save preset' }))
    expect(
      await within(dialog).findByText('A preset with this name already exists.'),
    ).toBeInTheDocument()
  })

  it('deletes a preset', async () => {
    const user = userEvent.setup()
    api.deletePreset.mockResolvedValue(undefined)
    open()
    await user.click(await screen.findByRole('button', { name: 'Delete Review 1' }))
    await waitFor(() => expect(api.deletePreset).toHaveBeenCalledWith('p1'))
  })
})

describe('recent changes', () => {
  it('lists who did what, in plain words', async () => {
    open()
    expect(await screen.findByText('turned on Mock tests')).toBeInTheDocument()
    expect(screen.getByText('applied the preset Review 1')).toBeInTheDocument()
    expect(screen.getAllByText('admin@college.edu')).toHaveLength(2)
  })

  it('shows an empty state before anything has changed', async () => {
    api.history.mockResolvedValue([])
    open()
    expect(await screen.findByText('No changes yet')).toBeInTheDocument()
  })
})
