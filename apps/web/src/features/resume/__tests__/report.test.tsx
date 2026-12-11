import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ReadinessGauge } from '@/components/ReadinessGauge'
import type { Quality, RoleReadiness } from '@/lib/api/resume-types'
import { marksFor, segmentText } from '../report/highlights'
import { ProgressNote } from '../report/ProgressNote'
import { QualityTab } from '../report/QualityTab'
import { verdictFor } from '../report/verdict'
import { makeDetail } from './support'

vi.mock('@/lib/api/resume-api', () => ({ resumeApi: { roles: vi.fn().mockResolvedValue([]) } }))

const role = (score: number, missingCore: number): RoleReadiness => ({
  roleId: 'backend-developer',
  name: 'Backend Developer',
  score,
  earned: 0,
  maximum: 0,
  byImportance: [],
  items: Array.from({ length: missingCore }, (_, i) => ({
    skillId: `s${i}`,
    name: `Skill ${i}`,
    importance: 'core',
    weight: 3,
    status: 'missing',
    strength: 0,
    points: 0,
  })),
})

describe('verdictFor', () => {
  it('names where the student stands and how many core skills to add', () => {
    expect(verdictFor(role(62, 3))).toBe(
      'Close to ready for Backend Developer: 3 core skills to add',
    )
    expect(verdictFor(role(40, 1))).toBe('Early stage for Backend Developer: 1 core skill to add')
    expect(verdictFor(role(80, 0))).toBe('Ready for Backend Developer: no core skills missing')
  })
})

describe('ReadinessGauge', () => {
  it.each([
    [49, 'early stage', 'stroke-danger'],
    [50, 'getting there', 'stroke-warning'],
    [74, 'getting there', 'stroke-warning'],
    [75, 'ready', 'stroke-success'],
  ])('colours %i by its band and says the band in words', (value, word, cls) => {
    const { container } = render(<ReadinessGauge value={value} label="Backend readiness" />)
    expect(screen.getByRole('img')).toHaveAccessibleName(
      `Backend readiness: ${value} out of 100, ${word}`,
    )
    expect(container.querySelector(`circle.${cls}`)).not.toBeNull()
  })
})

describe('highlights', () => {
  const detail = makeDetail()
  const text = detail.text

  it('marks applied, listed and possible skills where their evidence is', () => {
    const marks = marksFor(detail.result.skills)
    expect(marks.map((m) => m.kind)).toEqual(expect.arrayContaining(['listed', 'possible']))
    expect(marks.every((m) => m.end > m.start)).toBe(true)
    // Sorted and never overlapping.
    for (let i = 1; i < marks.length; i++)
      expect(marks[i]!.start).toBeGreaterThanOrEqual(marks[i - 1]!.end)
  })

  it('skips skills the student removed', () => {
    const all = marksFor(detail.result.skills)
    const without = marksFor(detail.result.skills, new Set(['python']))
    expect(without.length).toBe(all.length - 1)
  })

  it('cuts the text into pieces that join back to the original and split at the focus', () => {
    const segments = segmentText(text, marksFor(detail.result.skills), { start: 3, end: 12 })
    expect(segments.map((s) => s.text).join('')).toBe(text)
    expect(
      segments
        .filter((s) => s.focused)
        .map((s) => s.text)
        .join(''),
    ).toBe(text.slice(3, 12))
  })
})

describe('ProgressNote', () => {
  const progress = {
    since: '2026-12-03T10:00:00Z',
    deltas: { 'backend-developer': 12 },
    newSkills: ['Docker'],
  }

  it('shows the change since the earlier analysis and the new skills', () => {
    render(<ProgressNote progress={progress} roleId="backend-developer" />)
    expect(screen.getByText('+12 points since 3 Dec')).toBeInTheDocument()
    expect(screen.getByText('New: Docker')).toBeInTheDocument()
  })

  it('shows nothing without an earlier analysis or for a role it did not cover', () => {
    const { container, rerender } = render(<ProgressNote progress={null} roleId="x" />)
    expect(container).toBeEmptyDOMElement()
    rerender(<ProgressNote progress={progress} roleId="other-role" />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('QualityTab', () => {
  const quality: Quality = {
    score: 62.5,
    scores: [
      { group: 'structure', label: 'Structure', score: 75, weight: 0.25 },
      { group: 'impact', label: 'Impact', score: 50, weight: 0.35 },
    ],
    checks: [
      {
        id: 'a',
        group: 'impact',
        passed: false,
        severity: 'low',
        message: 'Name the tool.',
        start: 5,
        end: 20,
      },
      {
        id: 'b',
        group: 'impact',
        passed: false,
        severity: 'high',
        message: 'No bullets found.',
        start: null,
        end: null,
      },
      {
        id: 'c',
        group: 'contact',
        passed: true,
        severity: 'high',
        message: 'Email found.',
        start: 1,
        end: 4,
      },
    ],
  }

  it('lists failures worst first, points at the text, and tucks passes away', async () => {
    const onLocate = vi.fn()
    render(<QualityTab quality={quality} onLocate={onLocate} />)
    expect(screen.getByRole('img', { name: 'Impact: 50 out of 100' })).toBeInTheDocument()
    const messages = screen
      .getAllByText(/^(Name the tool|No bullets found)\.$/)
      .map((e) => e.textContent)
    expect(messages).toEqual(['No bullets found.', 'Name the tool.'])
    // Only the check with a position offers to show it.
    const show = screen.getAllByRole('button', { name: /Show in resume/ })
    expect(show).toHaveLength(1)
    await userEvent.click(show[0]!)
    expect(onLocate).toHaveBeenCalledWith(5, 20)
    expect(screen.getByText('1 checks passed')).toBeInTheDocument()
  })

  it('explains an analysis that has no quality data', () => {
    render(<QualityTab quality={null} onLocate={() => undefined} />)
    expect(screen.getByText(/before quality checks existed/)).toBeInTheDocument()
  })
})

describe('GapsTab', () => {
  it('links each missing skill to its training track', async () => {
    const { GapsTab } = await import('../report/GapsTab')
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <GapsTab roles={[role(40, 2)]} />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    const links = screen.getAllByRole('link')
    expect(links[0]).toHaveAttribute('href', '/s/training/technical?skill=s0')
    expect(within(links[0]!).getByText(/Open training/)).toBeInTheDocument()
  })
})
