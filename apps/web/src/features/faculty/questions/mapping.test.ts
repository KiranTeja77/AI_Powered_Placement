import { describe, expect, it } from 'vitest'
import { toInput } from './mapping'
import { questionSchema, type QuestionValues } from './schemas'

const coding: QuestionValues = {
  type: 'coding',
  text: 'Solve the practice problem and submit it.',
  topic: 'Arrays',
  departmentId: 'all',
  difficulty: 'easy',
  marks: '10',
  status: 'approved',
  explanation: 'Read the numbers and add the even ones.',
  options: [],
  numericAnswer: '',
  tolerance: '',
  acceptedAnswers: '',
  testCases: [],
  problemId: 'p1',
}

describe('coding question mapping', () => {
  it('sends the problem and no test cases when a practice problem is chosen', () => {
    const input = toInput(coding)
    expect(input.problemId).toBe('p1')
    expect(input.testCases).toBeNull()
  })

  it('needs test cases only when there is no practice problem', () => {
    expect(questionSchema.safeParse(coding).success).toBe(true)
    const manual = questionSchema.safeParse({ ...coding, problemId: '' })
    expect(manual.success).toBe(false)
    const input = toInput({ ...coding, problemId: '', testCases: [{ input: '1', expected: '1' }] })
    expect(input.problemId).toBeNull()
    expect(input.testCases).toHaveLength(1)
  })
})
