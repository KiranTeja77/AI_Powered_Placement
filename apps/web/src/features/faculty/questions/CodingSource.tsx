import {
  useWatch,
  type Control,
  type FieldErrors,
  type UseFormRegister,
  type UseFormSetValue,
} from 'react-hook-form'
import { SelectField } from '@/components/SelectField'
import { useFeature } from '@/features/flags/useFeatures'
import { FEATURE } from '@/features/flags/keys'
import { useManagedProblems } from '@/lib/api/coding-queries'
import { TestCasesEditor } from './TestCasesEditor'
import type { QuestionValues } from './schemas'

const NONE = 'none'

interface Props {
  control: Control<QuestionValues>
  register: UseFormRegister<QuestionValues>
  errors: FieldErrors<QuestionValues>
  setValue: UseFormSetValue<QuestionValues>
}

/**
 * A coding question is either a practice problem (when "Coding in mock tests" is on), marked from the
 * student's submissions, or a set of test cases that a teacher marks by hand.
 */
export function CodingSource({ control, register, errors, setValue }: Props) {
  const enabled = useFeature(FEATURE.codingInTests)
  const problems = useManagedProblems(enabled)
  const problemId = useWatch({ control, name: 'problemId' })
  const published = (problems.data ?? []).filter((p) => p.status === 'published')
  return (
    <div className="grid gap-4">
      {enabled && (
        <SelectField
          label="Practice problem"
          hint={
            problems.isError
              ? 'The problem list could not be loaded. Problem authoring must be on to pick one.'
              : 'Students solve this problem during the test. Marks follow the share of its tests they pass.'
          }
          value={problemId || NONE}
          onChange={(v) => setValue('problemId', v === NONE ? '' : v, { shouldDirty: true })}
          options={[
            { value: NONE, label: 'None, I will write test cases' },
            ...published.map((p) => ({ value: p.id, label: p.title })),
          ]}
        />
      )}
      {!problemId && <TestCasesEditor control={control} register={register} errors={errors} />}
    </div>
  )
}
