import { useId } from 'react'
import {
  Controller,
  type Control,
  type FieldErrors,
  type UseFormRegister,
  useWatch,
} from 'react-hook-form'
import { TextField } from '@/components/TextField'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Switch } from '@/components/ui/switch'
import type { AssessmentValues } from './schemas'

const LEVELS = [
  {
    value: 'off',
    label: 'Off',
    help: 'Nothing is watched. Answers are still saved, timed and shuffled for every student.',
  },
  {
    value: 'basic',
    label: 'Basic',
    help: 'Full screen is required, and leaving the tab or window, copying, pasting and right-clicking are logged as warnings.',
  },
  {
    value: 'strict',
    label: 'Strict',
    help: 'Basic, plus a camera check in the browser: no face, more than one face, or looking away for more than five seconds. Video stays on the device.',
  },
] as const

function Toggle({
  control,
  name,
  label,
  help,
}: {
  control: Control<AssessmentValues>
  name: 'autoSubmit' | 'allowBasicFallback'
  label: string
  help: string
}) {
  const id = useId()
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div>
        <Label htmlFor={id}>{label}</Label>
        <p id={`${id}-help`} className="text-sm text-text-muted">
          {help}
        </p>
      </div>
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <Switch
            id={id}
            aria-describedby={`${id}-help`}
            checked={field.value}
            onCheckedChange={field.onChange}
          />
        )}
      />
    </div>
  )
}

interface ProctoringFieldsProps {
  control: Control<AssessmentValues>
  register: UseFormRegister<AssessmentValues>
  errors: FieldErrors<AssessmentValues>
}

/** How closely the test is watched, and what happens at the warning limit. */
export function ProctoringFields({ control, register, errors }: ProctoringFieldsProps) {
  const level = useWatch({ control, name: 'proctoringLevel' })
  const legend = useId()
  return (
    <div>
      <p className="text-sm text-text-muted">
        Proctoring is a deterrent, not proof. Alerts are signals for a person to review. Students
        read what is watched and must agree before they start.
      </p>
      <p id={legend} className="pt-3 text-base font-medium text-text">
        Proctoring level
      </p>
      <Controller
        control={control}
        name="proctoringLevel"
        render={({ field }) => (
          <RadioGroup
            aria-labelledby={legend}
            value={field.value}
            onValueChange={field.onChange}
            className="gap-0 divide-y divide-border"
          >
            {LEVELS.map((l) => (
              <div key={l.value} className="flex items-start gap-3 py-3">
                <RadioGroupItem id={`level-${l.value}`} value={l.value} className="mt-1" />
                <div>
                  <Label htmlFor={`level-${l.value}`}>{l.label}</Label>
                  <p className="text-sm text-text-muted">{l.help}</p>
                </div>
              </div>
            ))}
          </RadioGroup>
        )}
      />
      {level !== 'off' && (
        <div className="border-t border-border pt-3">
          <div className="max-w-xs">
            <TextField
              label="Warning limit"
              inputMode="numeric"
              hint="Each warning is shown to the student. Default 5."
              error={errors.warningThreshold?.message}
              {...register('warningThreshold')}
            />
          </div>
          <div className="divide-y divide-border">
            <Toggle
              control={control}
              name="autoSubmit"
              label="Submit when the limit is reached"
              help="The attempt is submitted with the answers saved so far. Off means the student can go on, and the teacher sees the warnings."
            />
            {level === 'strict' && (
              <Toggle
                control={control}
                name="allowBasicFallback"
                label="Allow the basic level if the camera is not available"
                help="A student whose camera is blocked or missing can still take the test at the basic level. It is noted in the report."
              />
            )}
          </div>
        </div>
      )}
    </div>
  )
}
