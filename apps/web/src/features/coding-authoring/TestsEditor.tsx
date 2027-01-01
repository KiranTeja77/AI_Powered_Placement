import { Plus, Trash2 } from 'lucide-react'
import {
  useFieldArray,
  type Control,
  type FieldErrors,
  type UseFormRegister,
} from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import type { ProblemValues } from './schema'

interface Props {
  control: Control<ProblemValues>
  register: UseFormRegister<ProblemValues>
  errors: FieldErrors<ProblemValues>
  disabled: boolean
}

/** Samples are shown to students; hidden tests are not. Both are checked on Submit. */
export function TestsEditor({ control, register, errors, disabled }: Props) {
  const { fields, append, remove } = useFieldArray({ control, name: 'tests' })
  const groupError = errors.tests?.root?.message ?? errors.tests?.message
  return (
    <fieldset className="grid gap-3" disabled={disabled}>
      <legend className="mb-1 text-sm font-medium text-text">Tests</legend>
      <p className="text-sm text-text-muted">
        Samples are shown to students and run by the Run button. Hidden tests are used by Submit and
        are never sent to a student&apos;s browser. Whitespace at the end of a line is ignored when
        outputs are compared.
      </p>
      {fields.map((field, i) => (
        <div key={field.id} className="grid gap-2 rounded-md border border-border p-3">
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-sm text-text">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                {...register(`tests.${i}.sample`)}
              />
              Test {i + 1}: show to students as a sample
            </label>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Remove test ${i + 1}`}
              onClick={() => remove(i)}
            >
              <Trash2 />
            </Button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Textarea
              aria-label={`Test ${i + 1} input`}
              placeholder="Input"
              className="min-h-20 font-mono text-sm"
              {...register(`tests.${i}.input`)}
            />
            <div className="grid gap-1">
              <Textarea
                aria-label={`Test ${i + 1} expected output`}
                placeholder="Expected output"
                aria-invalid={errors.tests?.[i]?.output ? true : undefined}
                className="min-h-20 font-mono text-sm"
                {...register(`tests.${i}.output`)}
              />
              {errors.tests?.[i]?.output && (
                <p className="text-sm text-danger">{errors.tests[i]?.output?.message}</p>
              )}
            </div>
          </div>
          <Textarea
            aria-label={`Test ${i + 1} explanation`}
            placeholder="Explanation shown with a sample (optional)"
            className="min-h-10 text-sm"
            {...register(`tests.${i}.explanation`)}
          />
        </div>
      ))}
      {groupError && (
        <p role="alert" className="text-sm text-danger">
          {groupError}
        </p>
      )}
      <div>
        <Button
          type="button"
          variant="secondary"
          onClick={() => append({ sample: false, input: '', output: '', explanation: '' })}
        >
          <Plus /> Add test
        </Button>
      </div>
    </fieldset>
  )
}
