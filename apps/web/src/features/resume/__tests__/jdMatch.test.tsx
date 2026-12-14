import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { resumeApi } from '@/lib/api/resume-api'
import type { JdMatchDetail } from '@/lib/api/resume-types'
import { JdMatchResult } from '../report/JdMatchResult'
import { JdMatchTab } from '../report/JdMatchTab'

vi.mock('@/lib/api/resume-api', () => ({
  resumeApi: {
    jdMatches: vi.fn(),
    jdMatch: vi.fn(),
    createJdMatch: vi.fn(),
    deleteJdMatch: vi.fn(),
  },
}))

const match: JdMatchDetail = {
  id: 'm1',
  analysisId: 'a1',
  createdAt: '2026-12-01T10:00:00Z',
  text: 'x'.repeat(300),
  result: {
    engineVersion: '1.1.0',
    taxonomyVersion: 't',
    matchPercent: 40,
    earned: 4,
    maximum: 10,
    requirements: [
      {
        skillId: 'docker',
        name: 'Docker',
        category: 'DevOps',
        level: 'must',
        status: 'missing',
        strength: 0,
        start: 0,
        end: 6,
        matchedText: 'Docker',
        sentence: 'Hands-on experience with Docker.',
        sentenceStart: 0,
      },
      {
        skillId: 'python',
        name: 'Python',
        category: 'Languages',
        level: 'must',
        status: 'matched',
        strength: 1,
        start: 0,
        end: 6,
        matchedText: 'Python',
        sentence: 'Strong Python.',
        sentenceStart: 0,
      },
      {
        skillId: 'aws',
        name: 'AWS',
        category: 'Cloud',
        level: 'nice',
        status: 'partial',
        strength: 0.5,
        start: 0,
        end: 3,
        matchedText: 'AWS',
        sentence: 'Exposure to AWS.',
        sentenceStart: 0,
      },
    ],
    extra: [{ skillId: 'java', name: 'Java' }],
  },
}

function wrap(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

describe('JdMatchResult', () => {
  it('shows the gauge, levels, evidence sentences and extras', () => {
    render(<JdMatchResult match={match} />)
    expect(screen.getByRole('img', { name: /Job match: 40 out of 100/ })).toBeInTheDocument()
    expect(screen.getByText(/1 must-have skill missing: Docker/)).toBeInTheDocument()
    const must = screen.getByRole('region', { name: 'Must have' })
    expect(must).toHaveTextContent('Hands-on experience with Docker.')
    expect(must).toHaveTextContent('Not in your resume')
    expect(screen.getByRole('region', { name: 'Nice to have' })).toHaveTextContent('Listed only')
    expect(screen.getByRole('region', { name: 'Extra skills' })).toHaveTextContent('Java')
  })

  it('shows no meaning-level lines when that layer is off', () => {
    render(<JdMatchResult match={match} />)
    expect(screen.queryByTestId('jd-similarity')).toBeNull()
    expect(screen.queryByTestId('closest-sentence')).toBeNull()
  })

  it('shows the meaning-level similarity and the closest resume sentence per requirement', () => {
    const withSemantics: JdMatchDetail = {
      ...match,
      result: {
        ...match.result,
        semanticSimilarity: 0.6025,
        requirements: match.result.requirements.map((r, i) =>
          i === 0
            ? {
                ...r,
                semanticBest: {
                  sentence: '- Containerised the app with Compose.',
                  start: 10,
                  end: 50,
                  similarity: 0.49,
                },
              }
            : r,
        ),
      },
    }
    render(<JdMatchResult match={withSemantics} />)
    expect(screen.getByTestId('jd-similarity')).toHaveTextContent('0.60 (0 to 1)')
    const closest = screen.getAllByTestId('closest-sentence')
    expect(closest).toHaveLength(1)
    expect(closest[0]).toHaveTextContent('Closest in your resume (0.49)')
    expect(closest[0]).toHaveTextContent('“Containerised the app with Compose.”')
  })
})

describe('JdMatchTab', () => {
  beforeEach(() => {
    vi.mocked(resumeApi.jdMatches).mockResolvedValue([])
    vi.mocked(resumeApi.createJdMatch).mockResolvedValue(match)
    vi.mocked(resumeApi.jdMatch).mockResolvedValue(match)
  })

  it('keeps the button off until the text is long enough, then matches and shows the result', async () => {
    const user = userEvent.setup()
    wrap(<JdMatchTab analysisId="a1" />)
    const button = screen.getByRole('button', { name: 'Match job description' })
    expect(button).toBeDisabled()
    expect(await screen.findByText('No job matches yet')).toBeInTheDocument()

    await user.click(screen.getByLabelText('Job description'))
    await user.paste('y'.repeat(250))
    expect(button).toBeEnabled()
    await user.click(button)

    expect(resumeApi.createJdMatch).toHaveBeenCalledWith('a1', 'y'.repeat(250))
    expect(await screen.findByTestId('jd-result')).toBeInTheDocument()
  })

  it('shows a clear message when matching is unavailable and keeps the text', async () => {
    const { ApiError } = await import('@/lib/api/errors')
    vi.mocked(resumeApi.createJdMatch).mockRejectedValue(
      new ApiError({ status: 503, code: 'analysis_unavailable', message: 'x' }),
    )
    const user = userEvent.setup()
    wrap(<JdMatchTab analysisId="a1" />)
    await user.click(screen.getByLabelText('Job description'))
    await user.paste('y'.repeat(250))
    await user.click(screen.getByRole('button', { name: 'Match job description' }))
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('temporarily unavailable'),
    )
    expect(screen.getByLabelText('Job description')).toHaveValue('y'.repeat(250))
  })

  it('lists earlier matches and opens one', async () => {
    vi.mocked(resumeApi.jdMatches).mockResolvedValue([
      {
        id: 'm1',
        createdAt: match.createdAt,
        matchPercent: 40,
        matched: 1,
        partial: 1,
        missing: 1,
        total: 3,
        preview: 'Backend Developer',
      },
    ])
    const user = userEvent.setup()
    wrap(<JdMatchTab analysisId="a1" />)
    await user.click(await screen.findByRole('button', { name: 'Open match: Backend Developer' }))
    expect(await screen.findByTestId('jd-result')).toBeInTheDocument()
  })
})
