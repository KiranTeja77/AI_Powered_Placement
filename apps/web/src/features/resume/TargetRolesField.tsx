import { useEffect } from 'react'
import {
  Controller,
  type Control,
  type FieldValues,
  type Path,
  type PathValue,
} from 'react-hook-form'
import { Label } from '@/components/ui/label'
import { RolePicker } from './RolePicker'
import { useCareerInterests, useRoles } from './queries'

interface RolesForm extends FieldValues {
  targetRoles: string[]
}

/**
 * The target-role picker shared by the paste and upload forms. It starts from the roles the student
 * saved as career interests, once, unless they already picked some.
 */
export function TargetRolesField<T extends RolesForm>({
  control,
  getValues,
  setValue,
  value,
  error,
  disabled,
}: {
  control: Control<T>
  getValues: (name: Path<T>) => string[]
  setValue: (
    name: Path<T>,
    value: PathValue<T, Path<T>>,
    options?: { shouldDirty: boolean },
  ) => void
  value: string[]
  error?: string
  disabled: boolean
}) {
  const roles = useRoles()
  const interests = useCareerInterests()
  const saved = interests.data?.roleSlugs
  const known = roles.data

  useEffect(() => {
    if (!saved || !known || saved.length === 0) return
    if (getValues('targetRoles' as Path<T>).length > 0) return
    const slugs = known.map((r) => r.slug)
    setValue(
      'targetRoles' as Path<T>,
      saved.filter((s) => slugs.includes(s)) as PathValue<T, Path<T>>,
      { shouldDirty: false },
    )
  }, [saved, known, getValues, setValue])

  const fromInterests =
    !!saved &&
    saved.length > 0 &&
    value.length === saved.length &&
    saved.every((s) => value.includes(s))

  return (
    <div className="grid gap-1.5">
      <Label htmlFor="target-roles">Target roles</Label>
      <Controller
        control={control}
        name={'targetRoles' as Path<T>}
        render={({ field }) => (
          <RolePicker
            id="target-roles"
            roles={roles.data}
            loading={roles.isLoading}
            failed={roles.isError}
            onRetry={() => void roles.refetch()}
            value={field.value as string[]}
            onChange={field.onChange}
            disabled={disabled}
          />
        )}
      />
      {error && <p className="text-sm text-danger">{error}</p>}
      <p className="text-sm text-text-muted">
        {fromInterests
          ? 'Pre-selected from your career interests. Change them here for this analysis only.'
          : `Leave empty to compare your resume with all ${roles.data?.length ?? 'the'} roles.`}
      </p>
    </div>
  )
}
