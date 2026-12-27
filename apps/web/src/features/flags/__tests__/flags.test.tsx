import { screen, waitFor } from '@testing-library/react'
import { LayoutDashboard } from 'lucide-react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NAV, visibleNav, type NavItem } from '@/app/nav'
import { SidebarNav } from '@/app/SidebarNav'
import { renderScreen } from '@/features/student/__tests__/testing'
import { featureApi } from '@/lib/api/feature-api'
import StudentRoutes from '@/routes/StudentRoutes'
import { FeatureGate, FeatureRoute, NothingSwitchedOn } from '../FeatureGate'
import { render } from '@testing-library/react'

// The flag logic itself is tested here, so the global "every feature on" stand-in is switched off.
vi.unmock('@/features/flags/useFeatures')
vi.mock('@/lib/api/feature-api', () => ({ featureApi: { mine: vi.fn() } }))

const api = vi.mocked(featureApi)
const answer = (...enabled: string[]) => api.mine.mockResolvedValue({ enabled })

beforeEach(() => vi.clearAllMocks())

describe('FeatureGate', () => {
  it('shows its children only while the feature is on', async () => {
    answer('resume.analyzer')
    renderScreen(
      <>
        <FeatureGate flag="resume.analyzer">
          <p>analyzer card</p>
        </FeatureGate>
        <FeatureGate flag="assessments.mock_tests">
          <p>test card</p>
        </FeatureGate>
      </>,
    )
    expect(await screen.findByText('analyzer card')).toBeInTheDocument()
    expect(screen.queryByText('test card')).not.toBeInTheDocument()
  })

  it('shows nothing, and not the children, until the answer arrives', () => {
    api.mine.mockReturnValue(new Promise(() => undefined))
    renderScreen(
      <FeatureGate flag="resume.analyzer">
        <p>analyzer card</p>
      </FeatureGate>,
    )
    expect(screen.queryByText('analyzer card')).not.toBeInTheDocument()
  })

  it('shows the fallback while the feature is off', async () => {
    answer()
    renderScreen(
      <FeatureGate flag="resume.analyzer" fallback={<p>switched off</p>}>
        <p>analyzer card</p>
      </FeatureGate>,
    )
    expect(await screen.findByText('switched off')).toBeInTheDocument()
  })

  it('shows an empty state when nothing on a page is switched on', async () => {
    answer('resume.analyzer')
    renderScreen(<NothingSwitchedOn flags={['assessments.mock_tests', 'tp.drives']} />)
    expect(await screen.findByText('Nothing is switched on here yet')).toBeInTheDocument()
  })

  it('shows no empty state when one of the page flags is on', async () => {
    answer('tp.drives')
    renderScreen(<NothingSwitchedOn flags={['assessments.mock_tests', 'tp.drives']} />)
    await waitFor(() => expect(api.mine).toHaveBeenCalled())
    expect(screen.queryByText('Nothing is switched on here yet')).not.toBeInTheDocument()
  })
})

describe('routes', () => {
  it('a route whose feature is off shows the normal 404 page', async () => {
    answer('resume.analyzer')
    renderScreen(<FeatureRoute flag="assessments.mock_tests">test page</FeatureRoute>)
    expect(await screen.findByText('Page not found')).toBeInTheDocument()
    expect(screen.queryByText('test page')).not.toBeInTheDocument()
  })

  it('shows a loading skeleton, not the page, while the answer is on its way', () => {
    api.mine.mockReturnValue(new Promise(() => undefined))
    renderScreen(<FeatureRoute flag="assessments.mock_tests">test page</FeatureRoute>)
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument()
    expect(screen.queryByText('test page')).not.toBeInTheDocument()
  })

  it.each(['/assessments', '/roadmap', '/drives', '/interviews', '/progress'])(
    'the student route %s is a 404 while its feature is off',
    async (path) => {
      answer('resume.analyzer')
      renderScreen(<StudentRoutes />, { route: path, path: '/*' })
      expect(await screen.findByText('Page not found')).toBeInTheDocument()
    },
  )

  it('the same student route opens once its feature is on', async () => {
    answer('assessments.mock_tests')
    renderScreen(<StudentRoutes />, { route: '/assessments', path: '/*' })
    expect(await screen.findByRole('heading', { name: 'Assessments' })).toBeInTheDocument()
    expect(screen.queryByText('Page not found')).not.toBeInTheDocument()
  })
})

describe('navigation', () => {
  const student = NAV.STUDENT
  const only =
    (...keys: string[]) =>
    (f: string | undefined) =>
      f === undefined || keys.includes(f)

  it('hides the screens of switched-off features', () => {
    const labels = visibleNav(student, only('resume.analyzer')).map((i) => i.label)
    expect(labels).toContain('Resume analyzer')
    expect(labels).toContain('Overview')
    expect(labels).not.toContain('Assessments')
    expect(labels).not.toContain('Roadmap')
    expect(labels).not.toContain('Drives')
  })

  it('moves a section heading to the next visible item when its first item is hidden', () => {
    const items: NavItem[] = [
      { label: 'A', to: '/a', icon: LayoutDashboard },
      { label: 'B', to: '/b', icon: LayoutDashboard, group: 'Practice', feature: 'x' },
      { label: 'C', to: '/c', icon: LayoutDashboard, feature: 'y' },
    ]
    const shown = visibleNav(items, only('y'))
    expect(shown.map((i) => [i.label, i.group])).toEqual([
      ['A', undefined],
      ['C', 'Practice'],
    ])
  })

  it('drops the heading of a section with nothing visible', () => {
    const items: NavItem[] = [
      { label: 'A', to: '/a', icon: LayoutDashboard },
      { label: 'B', to: '/b', icon: LayoutDashboard, group: 'Practice', feature: 'x' },
      { label: 'C', to: '/c', icon: LayoutDashboard, group: 'Placements', feature: 'y' },
    ]
    expect(visibleNav(items, only('y')).map((i) => [i.label, i.group])).toEqual([
      ['A', undefined],
      ['C', 'Placements'],
    ])
    expect(visibleNav(items, only()).map((i) => i.group)).toEqual([undefined])
  })

  it('renders only the visible items in the sidebar', () => {
    const items = visibleNav(NAV.FACULTY, only('assessments.question_bank'))
    render(
      <MemoryRouter>
        <Routes>
          <Route path="*" element={<SidebarNav items={items} />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: 'Question bank' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Students' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Proctoring review' })).not.toBeInTheDocument()
    expect(screen.getByText('Assessments')).toBeInTheDocument()
  })

  it('every gated nav item names a real flag key', () => {
    const keys = new Set(
      Object.values(NAV)
        .flat()
        .flatMap((i) => (i.feature ? [i.feature] : [])),
    )
    expect(keys.size).toBeGreaterThan(10)
    for (const key of keys) expect(key).toMatch(/^[a-z]+\.[a-z_]+$/)
  })
})
