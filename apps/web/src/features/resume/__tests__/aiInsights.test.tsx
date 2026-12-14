import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { PredictedCategory, RoleReadiness } from '@/lib/api/resume-types'
import { AiLayersNote } from '../AiLayersNote'
import { AiInsightsTab } from '../report/AiInsightsTab'
import { ScoreHeader } from '../report/ScoreHeader'

const prediction: PredictedCategory = {
  categories: [
    { label: 'Python Developer', probability: 0.78 },
    { label: 'Data Science', probability: 0.04 },
    { label: 'React Developer', probability: 0.01 },
  ],
  topWords: [
    { word: 'python', weight: 0.9 },
    { word: 'django', weight: 0.5 },
  ],
  note: 'Trained on public resume data. Its categories do not map to our roles.',
  model: 'tfidf-svm',
}

const role = (id: string, name: string, score: number): RoleReadiness => ({
  roleId: id,
  name,
  score,
  earned: 0,
  maximum: 0,
  byImportance: [],
  items: [],
})

const roles = [
  role('backend-developer', 'Backend Developer', 30.8),
  role('data-analyst', 'Data Analyst', 62),
]

function tab(fits: Map<string, number>, shown: PredictedCategory | null | undefined = prediction) {
  return render(
    <TooltipProvider>
      <AiInsightsTab prediction={shown} roles={roles} fits={fits} />
    </TooltipProvider>,
  )
}

describe('AiInsightsTab', () => {
  it('shows the top categories with their probabilities, the words behind them and the note', () => {
    tab(new Map())
    const region = screen.getByRole('region', { name: 'Field your resume reads like' })
    expect(
      within(region).getByRole('img', { name: 'Python Developer: 78 percent' }),
    ).toBeInTheDocument()
    expect(within(region).getAllByRole('listitem').length).toBeGreaterThanOrEqual(5)
    expect(region).toHaveTextContent('Words that pushed toward Python Developer')
    expect(region).toHaveTextContent('django')
    expect(region).toHaveTextContent('do not map to our roles')
  })

  it('puts readiness and meaning-level fit side by side, with a dash where there is none', () => {
    tab(new Map([['backend-developer', 0.5532]]))
    const rows = screen.getAllByRole('row')
    const backend = rows.find((r) => r.textContent?.includes('Backend Developer'))!
    expect(backend).toHaveTextContent('30.8%')
    expect(backend).toHaveTextContent('0.55')
    const analyst = rows.find((r) => r.textContent?.includes('Data Analyst'))!
    expect(analyst).toHaveTextContent('62.0%')
    expect(analyst).toHaveTextContent('—')
  })

  it('explains the difference between readiness and fit in a tooltip', async () => {
    const user = userEvent.setup()
    tab(new Map([['backend-developer', 0.55]]))
    await user.hover(screen.getByRole('button', { name: /readiness and meaning-level fit differ/ }))
    expect(await screen.findAllByText(/does not change readiness/)).not.toHaveLength(0)
  })

  it('says so when the classifier and the fit were off, and still lists the layers', () => {
    tab(new Map(), null)
    expect(screen.getByText('No field prediction')).toBeInTheDocument()
    expect(screen.getByText(/The layer was off when it was made/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'How the AI layers work' })).toBeInTheDocument()
  })
})

describe('AiLayersNote', () => {
  it('names the layers and says the two that were tried are off', () => {
    render(<AiLayersNote />)
    for (const name of ['Rules', 'Pre-trained embeddings', 'Trained classifier']) {
      expect(screen.getByText(name)).toBeInTheDocument()
    }
    expect(screen.getByText(/switched off/)).toBeInTheDocument()
    expect(screen.getByText(/never change a skill or a score/)).toBeInTheDocument()
  })
})

describe('ScoreHeader', () => {
  it('shows the fit beside the readiness only for roles that have one', () => {
    render(
      <ScoreHeader
        roles={roles}
        quality={null}
        progress={null}
        fits={new Map([['backend-developer', 0.5532]])}
      />,
    )
    expect(screen.getAllByText(/Meaning-level fit/)).toHaveLength(1)
    expect(screen.getByText('0.55')).toBeInTheDocument()
  })
})
