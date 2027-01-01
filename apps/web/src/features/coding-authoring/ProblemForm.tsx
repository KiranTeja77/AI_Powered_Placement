import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { SelectField } from '@/components/SelectField'
import { TextareaField } from '@/components/TextareaField'
import { TextField } from '@/components/TextField'
import { Button } from '@/components/ui/button'
import { useSaveProblem } from '@/lib/api/coding-queries'
import { ApiError, describeError } from '@/lib/api/errors'
import { blankValues, problemSchema, toInput, type ProblemValues } from './schema'
import { TestsEditor } from './TestsEditor'

const DIFFICULTIES = [
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
]
const STATUSES = [
  { value: 'draft', label: 'Draft, not visible to students' },
  { value: 'published', label: 'Published' },
]

interface Props {
  id?: string
  initial?: ProblemValues
  /** A starter problem, or someone else's, is shown but cannot be saved. */
  readOnlyReason?: string
  backTo: string
}

export function ProblemForm({ id, initial, readOnlyReason, backTo }: Props) {
  const navigate = useNavigate()
  const save = useSaveProblem(id)
  const locked = readOnlyReason !== undefined
  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    formState: { errors },
  } = useForm<ProblemValues>({
    resolver: zodResolver(problemSchema),
    defaultValues: initial ?? blankValues(),
  })

  const difficulty = useWatch({ control, name: 'difficulty' })
  const status = useWatch({ control, name: 'status' })

  const onSubmit = handleSubmit(async (values) => {
    try {
      await save.mutateAsync(toInput(values))
      toast.success(id ? 'Problem saved' : 'Problem added')
      navigate(backTo)
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fieldErrors).length > 0) {
        for (const [field, message] of Object.entries(error.fieldErrors)) {
          setError(field as keyof ProblemValues, { message })
        }
      } else {
        toast.error(describeError(error))
      }
    }
  })

  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-3xl gap-4">
      {locked && (
        <p
          role="status"
          className="rounded-md border border-border bg-surface-muted p-3 text-sm text-text"
        >
          {readOnlyReason}
        </p>
      )}
      <fieldset disabled={locked} className="grid gap-4">
        <TextField label="Title" error={errors.title?.message} {...register('title')} />
        <TextareaField
          label="Statement"
          hint="Describe the input and output formats. Use **bold** and `code` if you need them."
          rows={8}
          error={errors.statement?.message}
          {...register('statement')}
        />
        <TextareaField
          label="Constraints"
          hint="One per line."
          rows={3}
          error={errors.constraints?.message}
          {...register('constraints')}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Difficulty"
            value={difficulty}
            onChange={(v) => setValue('difficulty', v as ProblemValues['difficulty'])}
            options={DIFFICULTIES}
          />
          <SelectField
            label="Status"
            value={status}
            onChange={(v) => setValue('status', v as ProblemValues['status'])}
            options={STATUSES}
          />
        </div>
        <TextField
          label="Topics"
          hint="Separate with commas, for example arrays, two pointers."
          error={errors.topics?.message}
          {...register('topics')}
        />
        <TextField
          label="Similar practice link"
          hint="Optional. A web address to a problem on another site. Links only, nothing is copied."
          error={errors.similarUrl?.message}
          {...register('similarUrl')}
        />
      </fieldset>
      <TestsEditor control={control} register={register} errors={errors} disabled={locked} />
      <div className="flex gap-2">
        <Button type="submit" disabled={locked || save.isPending}>
          {save.isPending ? 'Saving' : 'Save problem'}
        </Button>
        <Button asChild variant="secondary">
          <Link to={backTo}>Cancel</Link>
        </Button>
      </div>
    </form>
  )
}
