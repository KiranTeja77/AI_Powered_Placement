import { useCallback, useEffect, useRef, useState } from 'react'
import { studentApi } from '@/lib/api/assessment-api'
import type { SavedAnswer } from '@/lib/api/assessment-types'
import { ApiError } from '@/lib/api/errors'

export type SaveState = 'saved' | 'saving' | 'error'

/** How long to wait after the last change before saving, and before trying again after a failure. */
const SAVE_DELAY_MS = 800
const RETRY_DELAY_MS = 4000

export interface Autosave {
  answers: Record<string, string[]>
  flagged: ReadonlySet<string>
  state: SaveState
  setAnswer: (questionId: string, values: string[]) => void
  setFlag: (questionId: string, flagged: boolean) => void
  /** Saves everything that is waiting now. Resolves false if something could not be saved. */
  flush: () => Promise<boolean>
}

/**
 * The answers of an open attempt, saved to the server a moment after each change. The server keeps
 * them, so a refresh or a crash loses at most the last second of typing. A save that fails is tried
 * again until it works, and the player says so while it is failing.
 */
export function useAutosave(
  attemptId: string,
  initial: SavedAnswer[],
  onClosed: () => void,
): Autosave {
  const [answers, setAnswers] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(initial.map((a) => [a.questionId, a.values])),
  )
  const [flagged, setFlagged] = useState<ReadonlySet<string>>(
    () => new Set(initial.filter((a) => a.flagged).map((a) => a.questionId)),
  )
  const [state, setState] = useState<SaveState>('saved')

  const latest = useRef({ answers, flagged })
  const dirty = useRef(new Set<string>())
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const closed = useRef(onClosed)
  useEffect(() => {
    closed.current = onClosed
  }, [onClosed])

  const queueRef = useRef<() => Promise<boolean>>(() => Promise.resolve(true))

  /** Saves what is waiting. Calls queue up behind each other, so two saves never overlap. */
  const drain = useCallback(async (): Promise<boolean> => {
    let ok = true
    while (ok && dirty.current.size > 0) {
      const ids = [...dirty.current]
      dirty.current.clear()
      setState('saving')
      for (const id of ids) {
        try {
          await studentApi.saveAnswer(
            attemptId,
            id,
            latest.current.answers[id] ?? [],
            latest.current.flagged.has(id),
          )
        } catch (error) {
          if (error instanceof ApiError && error.code === 'attempt_closed') {
            dirty.current.clear()
            setState('saved')
            closed.current()
            return true
          }
          dirty.current.add(id)
          ok = false
        }
      }
    }
    setState(ok ? 'saved' : 'error')
    if (!ok) {
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => void queueRef.current(), RETRY_DELAY_MS)
    }
    return ok
  }, [attemptId])

  const chain = useRef<Promise<boolean>>(Promise.resolve(true))
  const queue = useCallback((): Promise<boolean> => {
    chain.current = chain.current.then(drain, drain)
    return chain.current
  }, [drain])

  useEffect(() => {
    queueRef.current = queue
  }, [queue])

  const schedule = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void queue(), SAVE_DELAY_MS)
  }, [queue])

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  const setAnswer = useCallback(
    (questionId: string, values: string[]) => {
      latest.current = {
        ...latest.current,
        answers: { ...latest.current.answers, [questionId]: values },
      }
      setAnswers(latest.current.answers)
      dirty.current.add(questionId)
      schedule()
    },
    [schedule],
  )

  const setFlag = useCallback(
    (questionId: string, value: boolean) => {
      const next = new Set(latest.current.flagged)
      if (value) next.add(questionId)
      else next.delete(questionId)
      latest.current = { ...latest.current, flagged: next }
      setFlagged(next)
      dirty.current.add(questionId)
      schedule()
    },
    [schedule],
  )

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    return queue()
  }, [queue])

  return { answers, flagged, state, setAnswer, setFlag, flush }
}
