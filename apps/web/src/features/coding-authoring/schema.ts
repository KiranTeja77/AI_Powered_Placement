import { z } from 'zod'
import type { AdminProblemDetail, ProblemInput } from '@/lib/api/coding-types'

export const problemSchema = z
  .object({
    title: z.string().trim().min(1, 'Enter a title').max(120, 'Use 120 characters or fewer'),
    statement: z.string().trim().min(1, 'Write the problem statement').max(8000, 'Too long'),
    constraints: z.string().max(2000, 'Too long'),
    difficulty: z.enum(['easy', 'medium', 'hard']),
    topics: z.string().trim().min(1, 'Add at least one topic'),
    similarUrl: z
      .string()
      .trim()
      .refine(
        (v) => v === '' || /^https?:\/\//.test(v),
        'Use a full web address starting with http',
      ),
    status: z.enum(['draft', 'published']),
    tests: z
      .array(
        z.object({
          sample: z.boolean(),
          input: z.string().max(20000, 'Too long'),
          output: z.string().trim().min(1, 'Enter the expected output').max(20000, 'Too long'),
          explanation: z.string().max(500, 'Use 500 characters or fewer'),
        }),
      )
      .min(1, 'Add tests'),
  })
  .superRefine((v, ctx) => {
    const samples = v.tests.filter((t) => t.sample).length
    if (samples < 1 || samples > 5) {
      ctx.addIssue({ code: 'custom', path: ['tests'], message: 'Mark 1 to 5 tests as samples' })
    }
    if (v.tests.length - samples < 1) {
      ctx.addIssue({ code: 'custom', path: ['tests'], message: 'Add at least one hidden test' })
    }
  })

export type ProblemValues = z.infer<typeof problemSchema>

export const blankValues = (): ProblemValues => ({
  title: '',
  statement: '',
  constraints: '',
  difficulty: 'easy',
  topics: '',
  similarUrl: '',
  status: 'draft',
  tests: [
    { sample: true, input: '', output: '', explanation: '' },
    { sample: false, input: '', output: '', explanation: '' },
  ],
})

export function toValues(p: AdminProblemDetail): ProblemValues {
  return {
    title: p.title,
    statement: p.statement,
    constraints: p.constraints ?? '',
    difficulty: p.difficulty,
    topics: p.topics.join(', '),
    similarUrl: p.similarUrl ?? '',
    status: p.status,
    tests: p.tests.map((t) => ({
      sample: t.sample,
      input: t.input,
      output: t.output,
      explanation: t.explanation ?? '',
    })),
  }
}

export function toInput(v: ProblemValues): ProblemInput {
  return {
    ...v,
    topics: v.topics
      .split(',')
      .map((t) => t.trim().toLowerCase().replace(/\s+/g, '-'))
      .filter(Boolean),
    tests: v.tests,
  }
}
