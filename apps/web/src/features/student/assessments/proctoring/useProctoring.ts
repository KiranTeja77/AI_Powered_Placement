import { useCallback, useEffect, useRef, useState } from 'react'
import { studentApi } from '@/lib/api/assessment-api'
import type { ProctoringState } from '@/lib/api/assessment-types'
import { ApiError } from '@/lib/api/errors'
import { clipboardAllowed, tabSessionId, WARNING_TEXT } from './events'

/** How often the tab says it is still here, and asks whether it still holds the attempt. */
export const HEARTBEAT_MS = 20_000
/** A blur that is really a tab switch is followed at once by the tab being hidden. */
const BLUR_SETTLE_MS = 300

export interface Warning {
  text: string
  count: number
  limit: number
}

export interface Proctoring {
  sessionId: string
  /** The last warning shown, for the screen and for screen readers. */
  warning: Warning | null
  warnings: number
  /** Another tab or device now holds the attempt, so this one is paused. */
  paused: boolean
  setPaused: (paused: boolean) => void
  /** Sends one event to the server; a camera check uses this. */
  report: (type: string) => void
  /** Makes this tab the holder again. The page then reloads so no stale answer is sent. */
  takeOver: () => Promise<void>
}

interface Options {
  attemptId: string
  state: ProctoringState
  /** The 1-based number of the question on screen. */
  questionNo: number
  /** Full screen was asked for, so leaving it is a warning. */
  expectFullscreen: boolean
  /** The attempt was closed by the server: time ran out, it was submitted elsewhere, or the limit was hit. */
  onClosed: () => void
}

/**
 * Everything a test tab does besides showing questions: it holds the attempt, says it is still there
 * every few seconds, and, when the test is proctored, turns what the browser notices into events. An event
 * is a type and a question number, never what the student typed or saw.
 */
export function useProctoring({
  attemptId,
  state,
  questionNo,
  expectFullscreen,
  onClosed,
}: Options): Proctoring {
  const sessionId = tabSessionId()
  const watched = state.level !== 'off'
  const [warnings, setWarnings] = useState(state.warnings)
  const [warning, setWarning] = useState<Warning | null>(null)
  const [paused, setPaused] = useState(false)
  const latest = useRef({ questionNo, onClosed, paused })
  useEffect(() => {
    latest.current = { questionNo, onClosed, paused }
  })

  const fail = useCallback((error: unknown) => {
    if (!(error instanceof ApiError)) return
    if (error.code === 'session_replaced') setPaused(true)
    if (error.code === 'attempt_closed') latest.current.onClosed()
  }, [])

  const report = useCallback(
    (type: string) => {
      if (!watched || latest.current.paused) return
      studentApi
        .sendEvent(attemptId, sessionId, type, latest.current.questionNo)
        .then((result) => {
          if (result.counted) {
            setWarnings(result.warnings)
            setWarning({
              text: WARNING_TEXT[type] ?? 'Something was flagged for review.',
              count: result.warnings,
              limit: result.warningLimit,
            })
          }
          if (result.autoSubmitted) latest.current.onClosed()
        })
        .catch(fail)
    },
    [attemptId, sessionId, watched, fail],
  )

  // Hold the attempt from this tab, then keep saying so. A reload keeps the same id, a second tab gets its own.
  useEffect(() => {
    let alive = true
    const check = (call: () => ReturnType<typeof studentApi.heartbeat>) =>
      call()
        .then((beat) => {
          if (!alive) return
          if (beat.status !== 'in_progress') latest.current.onClosed()
          else setPaused(!beat.active)
        })
        .catch(() => undefined)
    void check(() => studentApi.claimSession(attemptId, sessionId))
    const timer = setInterval(
      () => void check(() => studentApi.heartbeat(attemptId, sessionId)),
      HEARTBEAT_MS,
    )
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [attemptId, sessionId])

  // What the browser notices, only while the test is proctored and this tab holds it.
  useEffect(() => {
    if (!watched || paused) return
    let blurred = false
    let blurTimer: ReturnType<typeof setTimeout> | undefined
    const onVisibility = () => report(document.hidden ? 'tab_hidden' : 'tab_visible')
    const onBlur = () => {
      clearTimeout(blurTimer)
      blurTimer = setTimeout(() => {
        // Switching tabs hides the page as well; that is reported as a tab switch, not also as a blur.
        if (!document.hidden && !document.hasFocus()) {
          blurred = true
          report('window_blur')
        }
      }, BLUR_SETTLE_MS)
    }
    const onFocus = () => {
      clearTimeout(blurTimer)
      if (blurred) {
        blurred = false
        report('window_focus')
      }
    }
    const onFullscreen = () => {
      if (document.fullscreenElement) report('fullscreen_enter')
      else if (expectFullscreen) report('fullscreen_exit')
    }
    const block = (type: string) => (event: Event) => {
      if (clipboardAllowed(event.target)) return
      event.preventDefault()
      report(type)
    }
    const onCopy = block('copy_attempt')
    const onPaste = block('paste_attempt')
    const onMenu = block('context_menu')
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', onBlur)
    window.addEventListener('focus', onFocus)
    document.addEventListener('fullscreenchange', onFullscreen)
    document.addEventListener('copy', onCopy, true)
    document.addEventListener('cut', onCopy, true)
    document.addEventListener('paste', onPaste, true)
    document.addEventListener('contextmenu', onMenu, true)
    return () => {
      clearTimeout(blurTimer)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('fullscreenchange', onFullscreen)
      document.removeEventListener('copy', onCopy, true)
      document.removeEventListener('cut', onCopy, true)
      document.removeEventListener('paste', onPaste, true)
      document.removeEventListener('contextmenu', onMenu, true)
    }
  }, [watched, paused, expectFullscreen, report])

  const takeOver = useCallback(async () => {
    await studentApi.claimSession(attemptId, sessionId)
    window.location.reload()
  }, [attemptId, sessionId])

  return { sessionId, warning, warnings, paused, setPaused, report, takeOver }
}
