import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MyEventsSection } from '../results/MyEventsSection'
import { renderScreen } from './testing'

const api = vi.hoisted(() => ({ myEvents: vi.fn() }))
vi.mock('@/lib/api/assessment-api', () => ({ studentApi: api, facultyApi: {} }))

beforeEach(() => api.myEvents.mockReset())

describe('MyEventsSection', () => {
  it('lists what was noted, with the warning count, and says alerts are not proof', async () => {
    api.myEvents.mockResolvedValue({
      level: 'basic',
      warnings: 2,
      warningLimit: 5,
      autoSubmitted: false,
      events: [
        { id: 'e1', type: 'tab_hidden', at: '2027-01-01T10:05:00Z', questionNo: 2, counted: true },
        {
          id: 'e2',
          type: 'tab_visible',
          at: '2027-01-01T10:05:09Z',
          questionNo: 2,
          counted: false,
        },
      ],
    })
    renderScreen(<MyEventsSection attemptId="at1" />)
    expect(await screen.findByText('Monitoring during this test')).toBeInTheDocument()
    expect(screen.getByText(/signals for review, not proof/)).toBeInTheDocument()
    expect(screen.getByText(/Warnings shown: 2 of 5/)).toBeInTheDocument()
    expect(screen.getByText(/You switched to another tab or window/)).toBeInTheDocument()
    expect(screen.getByText(/Counted as a warning/)).toBeInTheDocument()
  })

  it('says when nothing was noted', async () => {
    api.myEvents.mockResolvedValue({
      level: 'strict',
      warnings: 0,
      warningLimit: 5,
      autoSubmitted: false,
      events: [],
    })
    renderScreen(<MyEventsSection attemptId="at1" />)
    expect(await screen.findByText('Nothing was noted.')).toBeInTheDocument()
  })

  it('shows nothing for a test without proctoring', async () => {
    api.myEvents.mockResolvedValue({
      level: 'off',
      warnings: 0,
      warningLimit: 5,
      autoSubmitted: false,
      events: [],
    })
    renderScreen(<MyEventsSection attemptId="at1" />)
    await vi.waitFor(() => expect(api.myEvents).toHaveBeenCalled())
    expect(screen.queryByText('Monitoring during this test')).not.toBeInTheDocument()
  })
})
