import type { LowConfidenceLine } from '@/lib/api/resume-types'

export interface Mark {
  start: number
  end: number
  confidence: number
}

export interface Piece {
  text: string
  /** The uncertain line this piece is part of, or null for ordinary text. */
  mark: Mark | null
}

/**
 * Where the uncertain lines are in the text as it is now. The student edits the text, so each line
 * is searched for again: a line they have fixed or deleted is no longer found, and no longer marked.
 * Lines come in reading order, so each search starts where the last one ended.
 */
export function findMarks(text: string, lines: LowConfidenceLine[]): Mark[] {
  const marks: Mark[] = []
  let from = 0
  for (const line of lines) {
    if (!line.text) continue
    const start = text.indexOf(line.text, from)
    if (start === -1) continue
    const end = start + line.text.length
    marks.push({ start, end, confidence: line.confidence })
    from = end
  }
  return marks
}

/** The text cut into plain and marked pieces, in order, with nothing lost. */
export function splitByMarks(text: string, marks: Mark[]): Piece[] {
  const pieces: Piece[] = []
  let at = 0
  for (const mark of marks) {
    if (mark.start > at) pieces.push({ text: text.slice(at, mark.start), mark: null })
    pieces.push({ text: text.slice(mark.start, mark.end), mark })
    at = mark.end
  }
  if (at < text.length) pieces.push({ text: text.slice(at), mark: null })
  return pieces
}
