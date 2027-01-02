import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { TextareaField } from '@/components/TextareaField'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { useReviewAttempt } from '@/lib/api/assessment-queries'
import type { ReviewOutcome } from '@/lib/api/assessment-types'
import { describeError } from '@/lib/api/errors'
import { OUTCOMES, reviewSchema, type ReviewValues } from './reviewSchema'

interface ReviewFormProps {
  attemptId: string
  outcome: ReviewOutcome | null
  note: string | null
}

/** The outcome and notes for one attempt. Saved to the server; earlier reviews fill the form in. */
export function ReviewForm({ attemptId, outcome, note }: ReviewFormProps) {
  const save = useReviewAttempt(attemptId)
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<ReviewValues>({
    resolver: zodResolver(reviewSchema),
    defaultValues: { outcome: outcome ?? undefined, notes: note ?? '' },
  })
  const onSubmit = (v: ReviewValues) =>
    save.mutate(
      { outcome: v.outcome, note: v.notes },
      {
        onSuccess: () => toast.success('Review saved'),
        onError: (error) => toast.error(`The review could not be saved. ${describeError(error)}`),
      },
    )
  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="grid gap-4 p-4">
      <Controller
        control={control}
        name="outcome"
        render={({ field }) => (
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-text">Review outcome</legend>
            <RadioGroup value={field.value ?? ''} onValueChange={field.onChange}>
              {OUTCOMES.map((o) => (
                <div key={o.value} className="flex items-start gap-2">
                  <RadioGroupItem id={`outcome-${o.value}`} value={o.value} className="mt-1" />
                  <Label htmlFor={`outcome-${o.value}`} className="grid gap-0.5 font-normal">
                    <span className="font-medium text-text">{o.label}</span>
                    <span className="text-sm text-text-muted">{o.help}</span>
                  </Label>
                </div>
              ))}
            </RadioGroup>
            {errors.outcome && <p className="mt-1 text-sm text-danger">{errors.outcome.message}</p>}
          </fieldset>
        )}
      />
      <TextareaField
        label="Notes"
        hint="Required unless there is no issue."
        error={errors.notes?.message}
        {...register('notes')}
      />
      <div>
        <Button type="submit" disabled={save.isPending}>
          Save review
        </Button>
      </div>
    </form>
  )
}
