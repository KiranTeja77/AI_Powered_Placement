import type { QuestionDetail, QuestionInput } from '@/lib/api/assessment-types'
import { ALL_DEPARTMENTS, type QuestionValues } from './schemas'

const num = (v: string) => (v.trim() === '' ? null : Number(v))

/** The form's text boxes turned into the record the API accepts. */
export function toInput(v: QuestionValues): QuestionInput {
  const choice = v.type === 'mcq_single' || v.type === 'mcq_multi'
  return {
    type: v.type,
    text: v.text.trim(),
    topic: v.topic.trim(),
    departmentId: v.departmentId === ALL_DEPARTMENTS ? null : v.departmentId,
    difficulty: v.difficulty,
    marks: Number(v.marks),
    explanation: v.explanation.trim(),
    status: v.status,
    options: choice
      ? v.options.filter((o) => o.text.trim() !== '').map((o) => ({ ...o, text: o.text.trim() }))
      : null,
    numericAnswer: v.type === 'numeric' ? num(v.numericAnswer) : null,
    tolerance: v.type === 'numeric' ? num(v.tolerance) : null,
    acceptedAnswers:
      v.type === 'short_answer'
        ? v.acceptedAnswers.split('\n').filter((a) => a.trim() !== '')
        : null,
    testCases: v.type === 'coding' && !v.problemId ? v.testCases : null,
    problemId: v.type === 'coding' && v.problemId ? v.problemId : null,
  }
}

/** A saved question turned back into form values, for editing. */
export function toValues(q: QuestionDetail): Partial<QuestionValues> {
  return {
    type: q.type,
    text: q.text,
    topic: q.topic,
    departmentId: q.departmentId ?? ALL_DEPARTMENTS,
    difficulty: q.difficulty,
    marks: String(q.marks),
    status: q.status,
    explanation: q.explanation,
    options: q.options ?? undefined,
    numericAnswer: q.numericAnswer === null ? '' : String(q.numericAnswer),
    tolerance: q.tolerance === null ? '' : String(q.tolerance),
    acceptedAnswers: (q.acceptedAnswers ?? []).join('\n'),
    testCases: q.testCases ?? undefined,
    problemId: q.problemId ?? '',
  }
}
