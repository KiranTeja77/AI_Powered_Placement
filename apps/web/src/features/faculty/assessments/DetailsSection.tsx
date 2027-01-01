import { FileText } from 'lucide-react'
import { Controller, type Control, type FieldErrors, type UseFormRegister } from 'react-hook-form'
import { Section } from '@/components/Section'
import { SelectField } from '@/components/SelectField'
import { TextField } from '@/components/TextField'
import { useDepartmentOptions } from '@/lib/api/useDepartments'
import { ALL_DEPARTMENTS, TRACKS, type AssessmentValues } from './schemas'

interface DetailsSectionProps {
  control: Control<AssessmentValues>
  register: UseFormRegister<AssessmentValues>
  errors: FieldErrors<AssessmentValues>
}

/** Title, track, audience, length, attempts and the window the test is open in. */
export function DetailsSection({ control, register, errors }: DetailsSectionProps) {
  const departments = useDepartmentOptions()
  return (
    <Section title="Details" icon={FileText} tone="primary">
      <div className="grid gap-4 p-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <TextField label="Title" error={errors.title?.message} {...register('title')} />
        </div>
        <Controller
          control={control}
          name="track"
          render={({ field }) => (
            <SelectField
              label="Track"
              value={field.value}
              onChange={field.onChange}
              options={[...TRACKS]}
              error={errors.track?.message}
            />
          )}
        />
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
        <TextField
          label="Duration (minutes)"
          inputMode="numeric"
          error={errors.durationMinutes?.message}
          {...register('durationMinutes')}
        />
        <TextField
          label="Total marks"
          inputMode="numeric"
          error={errors.totalMarks?.message}
          {...register('totalMarks')}
        />
        <TextField
          label="Attempts allowed"
          inputMode="numeric"
          hint="One means each student gets a single go."
          error={errors.maxAttempts?.message}
          {...register('maxAttempts')}
        />
        <div className="hidden sm:block" aria-hidden="true" />
        <TextField
          label="Window opens"
          type="datetime-local"
          error={errors.startsAt?.message}
          {...register('startsAt')}
        />
        <TextField
          label="Window closes"
          type="datetime-local"
          error={errors.endsAt?.message}
          {...register('endsAt')}
        />
      </div>
    </Section>
  )
}
