import { useEffect, useMemo, useRef } from 'react'
import { cn } from '@/lib/utils'
import { marksFor, segmentText, type MarkKind } from './highlights'
import type { ResumeSkill } from '@/lib/api/resume-types'

export interface Focus {
  start: number
  end: number
  /** Changes on every request, so asking for the same place twice flashes it twice. */
  nonce: number
}

const MARK_CLASS: Record<MarkKind, string> = {
  applied: 'underline decoration-success decoration-2 underline-offset-2',
  listed: 'underline decoration-warning decoration-2 underline-offset-2',
  possible: 'underline decoration-text-muted decoration-dotted decoration-2 underline-offset-2',
}

/** The student's text, as written, with their skills underlined and a place to point at. */
export function ResumeViewer({
  text,
  skills,
  removed,
  focus,
}: {
  text: string
  skills: ResumeSkill[]
  removed?: ReadonlySet<string>
  focus: Focus | null
}) {
  const marks = useMemo(() => marksFor(skills, removed), [skills, removed])
  const segments = useMemo(() => segmentText(text, marks, focus), [text, marks, focus])
  const focusedRef = useRef<HTMLSpanElement | null>(null)
  const firstFocused = segments.findIndex((s) => s.focused)

  useEffect(() => {
    focusedRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [focus?.nonce])

  return (
    <div
      role="document"
      aria-label="Your resume text"
      className="text-base leading-relaxed break-words whitespace-pre-wrap text-text"
    >
      {segments.map((s, i) => (
        <span
          key={s.start}
          ref={i === firstFocused ? focusedRef : undefined}
          data-start={s.start}
          className={cn(
            'transition-colors duration-150',
            s.mark && MARK_CLASS[s.mark.kind],
            s.focused && 'rounded-sm bg-primary-subtle',
          )}
        >
          {s.text}
        </span>
      ))}
    </div>
  )
}
