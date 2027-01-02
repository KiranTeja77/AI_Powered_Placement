import { renderHook, screen, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import StartPage from '../assessments/StartPage'
import { DeviceCheck } from '../assessments/DeviceCheck'
import { statusForError, useMediaCheck, type MediaCheck } from '../assessments/useMediaCheck'
import { renderScreen } from './testing'

const api = vi.hoisted(() => ({ assessment: vi.fn(), start: vi.fn() }))
vi.mock('@/lib/api/assessment-api', () => ({ studentApi: api, facultyApi: {} }))

const hooks = vi.hoisted(() => ({
  media: { status: 'idle', stream: null, hearing: false } as Partial<MediaCheck>,
  fullscreen: { supported: true, active: false, error: null as string | null },
}))
vi.mock('../assessments/useFullscreen', () => ({
  useFullscreen: () => ({ ...hooks.fullscreen, enter: vi.fn(), exit: vi.fn() }),
}))

function check(partial: Partial<MediaCheck>): MediaCheck {
  return { status: 'idle', stream: null, hearing: false, start: vi.fn(), stop: vi.fn(), ...partial }
}

describe('statusForError', () => {
  it.each([
    ['NotAllowedError', 'denied'],
    ['SecurityError', 'denied'],
    ['NotFoundError', 'no-device'],
    ['OverconstrainedError', 'no-device'],
    ['NotReadableError', 'in-use'],
    ['AbortError', 'in-use'],
    ['SomethingElse', 'error'],
  ])('%s becomes %s', (name, expected) => {
    expect(statusForError(new DOMException('x', name))).toBe(expected)
  })
})

describe('DeviceCheck', () => {
  it.each([
    ['denied', /access is blocked/],
    ['no-device', /No camera or microphone was found/],
    ['in-use', /being used by another app/],
    ['unsupported', /cannot reach a camera/],
  ] as const)('explains the %s state and offers another try', (status, message) => {
    render_(check({ status }))
    expect(screen.getByRole('alert')).toHaveTextContent(message)
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('says nothing is recorded or sent', () => {
    render_(check({}))
    expect(screen.getByText(/Nothing is recorded or sent/)).toBeInTheDocument()
  })

  it('starts the check on request', async () => {
    const c = check({})
    render_(c)
    await userEvent.click(screen.getByRole('button', { name: 'Check camera and microphone' }))
    expect(c.start).toHaveBeenCalled()
  })
})

function render_(c: MediaCheck) {
  return renderScreen(<DeviceCheck check={c} />)
}

describe('useMediaCheck', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('reports a blocked camera without keeping anything open', async () => {
    const getUserMedia = vi.fn().mockRejectedValue(new DOMException('no', 'NotAllowedError'))
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } })
    const { result } = renderHook(() => useMediaCheck())
    await act(() => result.current.start())
    expect(result.current.status).toBe('denied')
    expect(result.current.stream).toBeNull()
    expect(getUserMedia).toHaveBeenCalledWith({ video: true, audio: true })
  })

  it('asks for the camera only when no microphone is wanted', async () => {
    const getUserMedia = vi.fn().mockRejectedValue(new DOMException('no', 'NotAllowedError'))
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } })
    const { result } = renderHook(() => useMediaCheck({ audio: false }))
    await act(() => result.current.start())
    expect(getUserMedia).toHaveBeenCalledWith({ video: true, audio: false })
  })

  it('reports an unsupported browser', async () => {
    vi.stubGlobal('navigator', {})
    const { result } = renderHook(() => useMediaCheck())
    await act(() => result.current.start())
    expect(result.current.status).toBe('unsupported')
  })
})

function detail(level: 'off' | 'basic' | 'strict', allowBasicFallback = false) {
  return {
    id: 'x',
    title: 'Aptitude round 1',
    durationMinutes: 30,
    endsAt: '2027-01-08T09:00:00Z',
    questionCount: 10,
    totalMarks: 10,
    proctoring: { level, warningThreshold: 5, autoSubmit: false, allowBasicFallback },
  }
}

function workingCamera() {
  const track = { stop: vi.fn(), addEventListener: vi.fn() }
  const stream = { getTracks: () => [track] } as unknown as MediaStream
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn().mockResolvedValue(stream) } })
}

describe('StartPage', () => {
  beforeEach(() => {
    hooks.fullscreen = { supported: true, active: false, error: null }
    api.assessment.mockReset().mockResolvedValue(detail('strict', true))
    api.start.mockReset().mockResolvedValue({})
  })
  afterEach(() => vi.unstubAllGlobals())

  const open = () =>
    renderScreen(<StartPage />, {
      route: '/s/assessments/x/start',
      path: '/s/assessments/:id/start',
    })

  it('lists the rules, what is checked, what is stored and that alerts are not proof', async () => {
    open()
    expect(await screen.findByRole('heading', { name: /1\. Rules/ })).toBeInTheDocument()
    expect(await screen.findByText('Whether this window stays in full screen.')).toBeInTheDocument()
    expect(screen.getByText(/Stored: the type of each event/)).toBeInTheDocument()
    expect(screen.getByText(/Never stored or sent: video, pictures, audio/)).toBeInTheDocument()
    expect(screen.getByText(/signal for review, not proof/)).toBeInTheDocument()
  })

  it('shows no monitoring steps for a test without proctoring', async () => {
    api.assessment.mockResolvedValue(detail('off'))
    open()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Start assessment' })).toBeEnabled(),
    )
    expect(screen.queryByRole('heading', { name: /Monitoring/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Start assessment' }))
    await waitFor(() => expect(api.start).toHaveBeenCalledWith('x', undefined))
  })

  it('keeps Start disabled until consent, the camera and full screen are done, and says why', async () => {
    open()
    const start = await screen.findByRole('button', { name: 'Start assessment' })
    expect(start).toBeDisabled()
    await waitFor(() =>
      expect(
        screen.getByText(/To start, agree to monitoring, check your camera, enter full screen/),
      ).toBeInTheDocument(),
    )
    await userEvent.click(screen.getByRole('checkbox', { name: /I have read what is checked/ }))
    expect(start).toBeDisabled()
    expect(screen.getByText(/To start, check your camera, enter full screen/)).toBeInTheDocument()
  })

  it('does not ask for a camera at the basic level', async () => {
    api.assessment.mockResolvedValue(detail('basic'))
    hooks.fullscreen = { supported: true, active: true, error: null }
    open()
    await userEvent.click(
      await screen.findByRole('checkbox', { name: /I have read what is checked/ }),
    )
    expect(screen.queryByRole('button', { name: 'Check camera' })).not.toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Start assessment' })).toBeEnabled(),
    )
  })

  it('starts with the consent and the camera result once everything is done', async () => {
    hooks.fullscreen = { supported: true, active: true, error: null }
    workingCamera()
    open()
    await userEvent.click(
      await screen.findByRole('checkbox', { name: /I have read what is checked/ }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Check camera' }))
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Start assessment' })).toBeEnabled(),
    )
    expect(screen.getByText('All steps are done.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Start assessment' }))
    await waitFor(() =>
      expect(api.start).toHaveBeenCalledWith('x', { consent: true, camera: 'ok' }),
    )
  })

  it('offers the basic level when the camera is denied and the teacher allows it', async () => {
    hooks.fullscreen = { supported: true, active: true, error: null }
    vi.stubGlobal('navigator', {
      mediaDevices: {
        getUserMedia: vi.fn().mockRejectedValue(new DOMException('no', 'NotAllowedError')),
      },
    })
    open()
    await userEvent.click(
      await screen.findByRole('checkbox', { name: /I have read what is checked/ }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Check camera' }))
    await userEvent.click(
      await screen.findByRole('button', { name: 'Continue without the camera' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Start assessment' }))
    await waitFor(() =>
      expect(api.start).toHaveBeenCalledWith('x', { consent: true, camera: 'denied' }),
    )
  })

  it('blocks a strict test without a fallback when the camera is denied', async () => {
    api.assessment.mockResolvedValue(detail('strict', false))
    vi.stubGlobal('navigator', {
      mediaDevices: {
        getUserMedia: vi.fn().mockRejectedValue(new DOMException('no', 'NotAllowedError')),
      },
    })
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'Check camera' }))
    expect(await screen.findByText(/This test needs the camera/)).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Continue without the camera' }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start assessment' })).toBeDisabled()
  })
})
