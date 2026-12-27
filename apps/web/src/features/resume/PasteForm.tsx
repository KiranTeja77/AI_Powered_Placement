import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { FormError } from '@/features/auth/AuthLayout'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ApiError, applyFieldErrors, describeError } from '@/lib/api/errors'
import { MAX_TEXT } from '@/lib/api/resume-types'
import { cn } from '@/lib/utils'
import { AnalyzeProgress } from './AnalyzeProgress'
import { SectionChips } from './SectionChips'
import { SAMPLE_RESUME } from './sample'
import { countWords } from './sections'
import { useAnalyze } from './queries'
import { TargetRolesField } from './TargetRolesField'
import { analyzeSchema, describeLength, type AnalyzeValues } from './schemas'

const UNAVAILABLE =
  'Resume analysis is temporarily unavailable. Your text is still here, so try again in a moment.'

export function PasteForm() {
  const navigate = useNavigate()
  const analyze = useAnalyze()
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<AnalyzeValues>({
    resolver: zodResolver(analyzeSchema),
    defaultValues: { text: '', targetRoles: [] },
    // Hints show while typing; errors wait for a submit attempt, then update as the text changes.
    mode: 'onSubmit',
  })

  const text = useWatch({ control, name: 'text' })
  const chosen = useWatch({ control, name: 'targetRoles' })

  const length = describeLength(text)
  const busy = isSubmitting || analyze.isPending

  const onSubmit = async (values: AnalyzeValues) => {
    setFormError(null)
    try {
      const detail = await analyze.mutateAsync(values)
      navigate(`/s/resume/${detail.id}`)
    } catch (error) {
      if (error instanceof ApiError && error.status === 503) setFormError(UNAVAILABLE)
      else if (!applyFieldErrors(error, ['text', 'targetRoles'] as const, setError))
        setFormError(describeError(error))
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="max-w-4xl space-y-5">
      <div className="grid gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label htmlFor="resume-text">Resume text</Label>
          <div className="flex items-center gap-3 text-base">
            <button
              type="button"
              disabled={busy}
              onClick={() => setValue('text', SAMPLE_RESUME, { shouldDirty: true })}
              className="text-primary hover:underline disabled:opacity-50"
            >
              Paste sample resume
            </button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy || text.length === 0}
              onClick={() => setValue('text', '', { shouldDirty: true })}
            >
              Clear
            </Button>
          </div>
        </div>
        <SectionChips text={text} />
        <Textarea
          id="resume-text"
          rows={14}
          placeholder="Paste the text of your resume here"
          aria-invalid={errors.text ? true : undefined}
          aria-describedby={`resume-text-count${errors.text ? ' resume-text-error' : ''}`}
          disabled={busy}
          className="min-h-[420px] resize-y p-4 leading-relaxed"
          {...register('text')}
        />
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
          {errors.text ? (
            <p id="resume-text-error" className="text-sm text-danger">
              {errors.text.message}
            </p>
          ) : (
            <p
              className={cn(
                'text-sm',
                length.tone === 'warning' && 'text-warning-text',
                length.tone === 'danger' && 'text-danger',
                length.tone === 'neutral' && 'text-text-muted',
              )}
            >
              {length.message}
            </p>
          )}
          <p id="resume-text-count" aria-live="polite" className="text-sm text-text-muted">
            {countWords(text).toLocaleString('en-US')} words · {text.length.toLocaleString('en-US')}{' '}
            of {MAX_TEXT.toLocaleString('en-US')} characters
          </p>
        </div>
        <p className="text-sm text-text-muted">Paste plain text from your resume.</p>
      </div>

      <TargetRolesField
        control={control}
        getValues={getValues}
        setValue={setValue}
        value={chosen}
        error={errors.targetRoles?.message}
        disabled={busy}
      />

      <FormError message={formError} />
      {analyze.isPending && <AnalyzeProgress />}
      <Button type="submit" disabled={busy}>
        {busy ? 'Analyzing resume' : 'Analyze resume'}
      </Button>
    </form>
  )
}
