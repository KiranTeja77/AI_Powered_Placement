import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { z } from 'zod'
import { TextField } from '@/components/TextField'
import { Button } from '@/components/ui/button'
import { ApiError, describeError } from '@/lib/api/errors'
import { useSetupRoadmap } from '@/lib/api/roadmap-queries'
import type { RoadmapSettings } from '@/lib/api/roadmap-types'

const schema = z.object({
  weeklyHours: z
    .number({ message: 'Enter the hours you can spare each week' })
    .int('Use a whole number of hours')
    .min(2, 'Plan at least 2 hours a week')
    .max(40, 'Plan at most 40 hours a week'),
  targetDate: z.string().refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Enter a date'),
})
type Values = z.infer<typeof schema>

/** The two answers the planner needs: how many hours a week, and optionally by when. */
export function SetupForm({
  current,
  onDone,
}: {
  current?: RoadmapSettings | null
  onDone?: () => void
}) {
  const setup = useSetupRoadmap()
  const [problem, setProblem] = useState<string | null>(null)
  const [needsAnalysis, setNeedsAnalysis] = useState(false)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      weeklyHours: current?.weeklyHours ?? 6,
      targetDate: current?.targetDate ?? '',
    },
  })

  const onSubmit = (values: Values) => {
    setProblem(null)
    setNeedsAnalysis(false)
    setup.mutate(
      { weeklyHours: values.weeklyHours, targetDate: values.targetDate || undefined },
      {
        onSuccess: () => onDone?.(),
        onError: (error) => {
          if (error instanceof ApiError && error.fieldErrors.analysis) {
            setNeedsAnalysis(true)
            return
          }
          if (error instanceof ApiError && error.fieldErrors.targetDate) {
            setError('targetDate', { message: error.fieldErrors.targetDate })
            return
          }
          setProblem(describeError(error))
        },
      },
    )
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <TextField
        label="Hours you can spare each week"
        type="number"
        inputMode="numeric"
        min={2}
        max={40}
        hint="Between 2 and 40. Each week of the plan stays within this."
        error={errors.weeklyHours?.message}
        {...register('weeklyHours', { valueAsNumber: true })}
      />
      <TextField
        label="Target date (optional)"
        type="date"
        hint="For example a drive you are preparing for. Up to 26 weeks ahead; without one the plan covers 8 weeks."
        error={errors.targetDate?.message}
        {...register('targetDate')}
      />
      {needsAnalysis && (
        <p role="alert" className="text-sm text-danger-text">
          The plan starts from your skill gaps, so it needs a resume analysis first.{' '}
          <Link to="/s/resume" className="text-primary underline underline-offset-2">
            Analyze your resume
          </Link>
        </p>
      )}
      {problem && (
        <p role="alert" className="text-sm text-danger-text">
          {problem}
        </p>
      )}
      <div>
        <Button type="submit" disabled={setup.isPending}>
          {setup.isPending ? 'Building the plan' : current ? 'Save and re-plan' : 'Build my plan'}
        </Button>
      </div>
    </form>
  )
}
