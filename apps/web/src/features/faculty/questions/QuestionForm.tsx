import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { SelectField } from '@/components/SelectField'
import { TextareaField } from '@/components/TextareaField'
import { TextField } from '@/components/TextField'
import { Button } from '@/components/ui/button'
import { useSaveQuestion } from '@/lib/api/assessment-queries'
import { ApiError, describeError } from '@/lib/api/errors'
import { useDepartmentOptions } from '@/lib/api/useDepartments'
import { OptionsEditor } from './OptionsEditor'
import { toInput } from './mapping'
import {
  ALL_DEPARTMENTS,
  DIFFICULTIES,
  QUESTION_TYPES,
  STATUS_OPTIONS,
  questionSchema,
  type QuestionValues,
} from './schemas'
import { CodingSource } from './CodingSource'

const blankOptions = () => [
  { text: '', correct: false },
  { text: '', correct: false },
]

interface QuestionFormProps {
  /** Set when editing; absent when creating. */
  id?: string
  initial?: Partial<QuestionValues>
  /** A question that is frozen, or not yours, is shown but cannot be saved. */
  readOnlyReason?: string
}

export function QuestionForm({ id, initial, readOnlyReason }: QuestionFormProps) {
  const navigate = useNavigate()
  const save = useSaveQuestion(id)
  const departments = useDepartmentOptions()
  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    formState: { errors },
  } = useForm<QuestionValues>({
    resolver: zodResolver(questionSchema),
    defaultValues: {
      type: 'mcq_single',
      text: '',
      topic: '',
      departmentId: '',
      difficulty: 'medium',
      status: 'approved',
      marks: '1',
      explanation: '',
      options: blankOptions(),
      numericAnswer: '',
      tolerance: '',
      acceptedAnswers: '',
      testCases: [{ input: '', expected: '' }],
      problemId: '',
      ...initial,
    },
  })
  const type = useWatch({ control, name: 'type' })
  const locked = readOnlyReason !== undefined

  const onSubmit = handleSubmit(async (values) => {
    try {
      await save.mutateAsync(toInput(values))
      toast.success(id ? 'Question saved' : 'Question added to the bank')
      navigate('/f/questions')
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fieldErrors).length > 0) {
        for (const [field, message] of Object.entries(error.fieldErrors)) {
          setError(field as keyof QuestionValues, { message })
        }
      } else {
        toast.error(`The question could not be saved. ${describeError(error)}`)
      }
    }
  })

  return (
    <form
      noValidate
      onSubmit={onSubmit}
      className="grid max-w-3xl gap-4 rounded-md border border-border bg-surface p-4"
    >
      {locked && (
        <p
          role="note"
          className="rounded-md border border-border bg-surface-muted px-3 py-2 text-base text-text"
        >
          {readOnlyReason}
        </p>
      )}
      <fieldset disabled={locked || save.isPending} className="grid min-w-0 gap-4">
        <Controller
          control={control}
          name="type"
          render={({ field }) => (
            <SelectField
              label="Question type"
              value={field.value}
              onChange={field.onChange}
              options={[...QUESTION_TYPES]}
              error={errors.type?.message}
            />
          )}
        />
        <TextareaField
          label={type === 'coding' ? 'Problem statement' : 'Question'}
          error={errors.text?.message}
          {...register('text')}
        />

        {(type === 'mcq_single' || type === 'mcq_multi') && (
          <OptionsEditor
            control={control}
            setValue={setValue}
            errors={errors}
            single={type === 'mcq_single'}
          />
        )}
        {type === 'numeric' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Correct answer"
              inputMode="decimal"
              error={errors.numericAnswer?.message}
              {...register('numericAnswer')}
            />
            <TextField
              label="Tolerance (optional)"
              inputMode="decimal"
              hint="Answers within this distance of the correct one are accepted."
              error={errors.tolerance?.message}
              {...register('tolerance')}
            />
          </div>
        )}
        {type === 'short_answer' && (
          <TextareaField
            label="Accepted answers"
            hint="One per line. Matching ignores case and extra spaces."
            error={errors.acceptedAnswers?.message}
            {...register('acceptedAnswers')}
          />
        )}
        {type === 'coding' && (
          <CodingSource control={control} register={register} errors={errors} setValue={setValue} />
        )}

        <TextareaField
          label="Explanation"
          hint="Shown to students when they review the answer."
          error={errors.explanation?.message}
          {...register('explanation')}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Topic" error={errors.topic?.message} {...register('topic')} />
          <Controller
            control={control}
            name="departmentId"
            render={({ field }) => (
              <SelectField
                label="Department"
                value={field.value}
                onChange={field.onChange}
                options={[
                  { value: ALL_DEPARTMENTS, label: 'All departments' },
                  ...departments.options,
                ]}
                placeholder={departments.isLoading ? 'Loading departments' : 'Select a department'}
                error={errors.departmentId?.message}
              />
            )}
          />
          <Controller
            control={control}
            name="difficulty"
            render={({ field }) => (
              <SelectField
                label="Difficulty"
                value={field.value}
                onChange={field.onChange}
                options={[...DIFFICULTIES]}
                error={errors.difficulty?.message}
              />
            )}
          />
          <TextField
            label="Marks"
            inputMode="decimal"
            error={errors.marks?.message}
            {...register('marks')}
          />
          <Controller
            control={control}
            name="status"
            render={({ field }) => (
              <SelectField
                label="Review status"
                value={field.value}
                onChange={field.onChange}
                options={[...STATUS_OPTIONS]}
                error={errors.status?.message}
              />
            )}
          />
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
        <Button type="submit" disabled={locked || save.isPending}>
          {save.isPending ? 'Saving' : 'Save question'}
        </Button>
        <Link to="/f/questions" className="text-base text-primary hover:underline">
          Cancel
        </Link>
      </div>
    </form>
  )
}
