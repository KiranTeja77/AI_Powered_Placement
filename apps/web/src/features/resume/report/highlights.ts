import type { ResumeSkill } from '@/lib/api/resume-types'

export type MarkKind = 'applied' | 'listed' | 'possible'

export interface Mark {
  start: number
  end: number
  kind: MarkKind
  skillId: string
}

export interface Segment {
  start: number
  end: number
  text: string
  mark: Mark | null
  /** Part of the range the student just asked to see. */
  focused: boolean
}

/**
 * The places to underline: every piece of evidence for every skill. A skill found in a project or
 * experience is "applied", one found only in a skills list is "listed", and a close spelling the
 * student has not confirmed is "possible". Overlapping spans keep the first.
 */
export function marksFor(skills: ResumeSkill[], removed: ReadonlySet<string> = new Set()): Mark[] {
  const marks: Mark[] = []
  for (const skill of skills) {
    if (removed.has(skill.id)) continue
    for (const e of skill.evidence) {
      const applied = e.section === 'projects' || e.section === 'experience'
      const kind: MarkKind =
        skill.status === 'possible' ? 'possible' : applied ? 'applied' : 'listed'
      marks.push({ start: e.start, end: e.end, kind, skillId: skill.id })
    }
  }
  marks.sort((a, b) => a.start - b.start || b.end - a.end)
  const kept: Mark[] = []
  let edge = 0
  for (const m of marks) {
    if (m.start >= edge && m.end > m.start) {
      kept.push(m)
      edge = m.end
    }
  }
  return kept
}

/** Cuts the text into pieces so each piece has one mark (or none) and is wholly inside the focus or not. */
export function segmentText(
  text: string,
  marks: Mark[],
  focus: { start: number; end: number } | null,
): Segment[] {
  const cuts = new Set<number>([0, text.length])
  for (const m of marks) {
    cuts.add(m.start)
    cuts.add(m.end)
  }
  if (focus) {
    cuts.add(Math.max(0, Math.min(text.length, focus.start)))
    cuts.add(Math.max(0, Math.min(text.length, focus.end)))
  }
  const points = [...cuts].filter((c) => c >= 0 && c <= text.length).sort((a, b) => a - b)
  const out: Segment[] = []
  let mi = 0
  for (let i = 0; i < points.length - 1; i++) {
    const start = points[i]!
    const end = points[i + 1]!
    while (mi < marks.length && marks[mi]!.end <= start) mi++
    const mark = marks[mi] && marks[mi]!.start <= start && marks[mi]!.end >= end ? marks[mi]! : null
    out.push({
      start,
      end,
      text: text.slice(start, end),
      mark,
      focused: focus !== null && start >= focus.start && end <= focus.end,
    })
  }
  return out
}
