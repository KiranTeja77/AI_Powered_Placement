import { zodResolver } from '@hookform/resolvers/zod'
import { Accessibility } from 'lucide-react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Section } from '@/components/Section'
import { TextField } from '@/components/TextField'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { useExemptions, useGrantExemption, useRemoveExemption } from '@/lib/api/assessment-queries'
import { describeError } from '@/lib/api/errors'
import { exemptionSchema, type ExemptionValues } from './exemptionSchema'

/** Extra time and no-camera exemptions for one test. Exempt attempts are marked in the report. */
export function ExemptionsPanel({ assessmentId }: { assessmentId: string }) {
  const list = useExemptions(assessmentId)
  const grant = useGrantExemption(assessmentId)
  const remove = useRemoveExemption(assessmentId)
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ExemptionValues>({
    resolver: zodResolver(exemptionSchema),
    defaultValues: { studentEmail: '', extraMinutes: '0', noCamera: false, note: '' },
  })
  const onSubmit = (v: ExemptionValues) =>
    grant.mutate(
      {
        studentEmail: v.studentEmail,
        extraMinutes: Number(v.extraMinutes),
        noCamera: v.noCamera,
        note: v.note || undefined,
      },
      {
        onSuccess: () => {
          toast.success('Exemption saved')
          reset()
        },
        onError: (error) =>
          toast.error(`The exemption could not be saved. ${describeError(error)}`),
      },
    )
  return (
    <Section
      title="Exemptions for this test"
      icon={Accessibility}
      tone="teal"
      description="Extra time and no camera check, for students who need them. Exempt attempts are marked in the report."
    >
      <div className="grid gap-6 p-4 lg:grid-cols-2">
        <form noValidate onSubmit={handleSubmit(onSubmit)} className="grid content-start gap-3">
          <TextField
            label="Student email"
            type="email"
            autoComplete="off"
            error={errors.studentEmail?.message}
            {...register('studentEmail')}
          />
          <TextField
            label="Extra minutes"
            inputMode="numeric"
            error={errors.extraMinutes?.message}
            {...register('extraMinutes')}
          />
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="exempt-no-camera">No camera check</Label>
            <Controller
              control={control}
              name="noCamera"
              render={({ field }) => (
                <Switch
                  id="exempt-no-camera"
                  checked={field.value}
                  onCheckedChange={field.onChange}
                />
              )}
            />
          </div>
          <TextField label="Note (optional)" error={errors.note?.message} {...register('note')} />
          <div>
            <Button type="submit" disabled={grant.isPending}>
              Save exemption
            </Button>
          </div>
        </form>
        <div>
          {list.isLoading ? (
            <Skeleton className="h-20 w-full" />
          ) : (list.data ?? []).length === 0 ? (
            <p className="text-base text-text-muted">No exemptions for this test.</p>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {list.data?.map((e) => (
                <li
                  key={e.studentId}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-base"
                >
                  <span>
                    <span className="block text-text">{e.studentName}</span>
                    <span className="block text-sm text-text-muted">
                      {e.extraMinutes > 0 && `${e.extraMinutes} extra minutes. `}
                      {e.noCamera && 'No camera check. '}
                      {e.note}
                    </span>
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(e.studentId)}
                  >
                    Remove<span className="sr-only"> exemption for {e.studentName}</span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Section>
  )
}
