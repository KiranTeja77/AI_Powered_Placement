import { zodResolver } from '@hookform/resolvers/zod'
import { Download, FileText } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { z } from 'zod'
import { FormError } from '@/features/auth/AuthLayout'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { ApiError, applyFieldErrors, describeError } from '@/lib/api/errors'
import { MAX_TEXT, type UploadedFile } from '@/lib/api/resume-types'
import { cn } from '@/lib/utils'
import { AnalyzeProgress } from '../AnalyzeProgress'
import { useAnalyze } from '../queries'
import { analyzeSchema, describeLength } from '../schemas'
import { countWords } from '../sections'
import { TargetRolesField } from '../TargetRolesField'
import { findMarks } from './lowConfidence'
import { ReviewEditor } from './ReviewEditor'
import { UncertainLines } from './UncertainLines'
import { describeReading, formatSize } from './describe'

const reviewSchema = analyzeSchema.extend({
  checked: z.boolean().refine((v) => v, 'Confirm that you checked the text'),
})
type ReviewValues = z.infer<typeof reviewSchema>

const UNAVAILABLE =
  'Resume analysis is temporarily unavailable. Your text is still here, so try again in a moment.'

/**
 * The step between reading a file and analyzing it. The text is the student's to fix: the reading
 * may have made mistakes, and what they confirm here is what gets analyzed.
 */
export function ReviewStep({
  uploaded,
  onDiscard,
}: {
  uploaded: UploadedFile
  onDiscard: () => void
}) {
  const { file, extraction } = uploaded
  const navigate = useNavigate()
  const analyze = useAnalyze()
  const [formError, setFormError] = useState<string | null>(null)
  const textarea = useRef<HTMLTextAreaElement>(null)

  const {
    control,
    handleSubmit,
    setError,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<ReviewValues>({
    resolver: zodResolver(reviewSchema),
    defaultValues: { text: extraction.text, targetRoles: [], checked: false },
    mode: 'onSubmit',
  })
  const text = useWatch({ control, name: 'text' })
  const chosen = useWatch({ control, name: 'targetRoles' })
  const checked = useWatch({ control, name: 'checked' })
  const marks = useMemo(
    () => findMarks(text, extraction.lowConfidenceLines),
    [text, extraction.lowConfidenceLines],
  )
  const length = describeLength(text)
  const busy = isSubmitting || analyze.isPending

  const onSubmit = async (values: ReviewValues) => {
    setFormError(null)
    try {
      const detail = await analyze.mutateAsync({
        text: values.text,
        targetRoles: values.targetRoles,
        fileId: file.id,
      })
      navigate(`/s/resume/${detail.id}`)
    } catch (error) {
      if (error instanceof ApiError && error.status === 503) setFormError(UNAVAILABLE)
      else if (!applyFieldErrors(error, ['text', 'targetRoles'] as const, setError))
        setFormError(describeError(error))
    }
  }

  const jumpTo = (start: number, end: number) => {
    const box = textarea.current
    if (!box) return
    box.focus()
    box.setSelectionRange(start, end)
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-surface p-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-primary-subtle text-primary">
          <FileText className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-medium text-text">{file.name}</p>
          <p className="text-sm text-text-muted">
            {formatSize(file.sizeBytes)} · {describeReading(extraction)}
          </p>
        </div>
        <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={onDiscard}>
          Choose another file
        </Button>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="review-text">Text read from your file</Label>
        <p className="text-sm text-text-muted">
          Read it through and fix anything that was read wrongly. This is the text that will be
          analyzed.
          {extraction.lowConfidenceLines.length > 0 &&
            ' Lines the reader was unsure about are shaded.'}
        </p>
        <ReviewEditor
          id="review-text"
          value={text}
          onChange={(value) => setValue('text', value, { shouldDirty: true })}
          marks={marks}
          disabled={busy}
          invalid={!!errors.text}
          describedBy="review-text-count"
          textareaRef={textarea}
        />
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
          {errors.text ? (
            <p role="alert" className="text-sm text-danger">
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
          <p id="review-text-count" aria-live="polite" className="text-sm text-text-muted">
            {countWords(text).toLocaleString('en-US')} words · {text.length.toLocaleString('en-US')}{' '}
            of {MAX_TEXT.toLocaleString('en-US')} characters
          </p>
        </div>
        <UncertainLines marks={marks} text={text} onShow={jumpTo} />
      </div>

      <TargetRolesField
        control={control}
        getValues={getValues}
        setValue={setValue}
        value={chosen}
        error={errors.targetRoles?.message}
        disabled={busy}
      />

      <div className="grid gap-1.5">
        <div className="flex items-start gap-2">
          <Checkbox
            id="review-checked"
            checked={checked}
            disabled={busy}
            onCheckedChange={(value) =>
              setValue('checked', value === true, { shouldValidate: !!errors.checked })
            }
            aria-invalid={errors.checked ? true : undefined}
          />
          <Label htmlFor="review-checked" className="font-normal leading-snug">
            I read the text and fixed what was wrong
          </Label>
        </div>
        {errors.checked && (
          <p role="alert" className="text-sm text-danger">
            {errors.checked.message}
          </p>
        )}
      </div>

      <FormError message={formError} />
      {analyze.isPending && <AnalyzeProgress />}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={busy}>
          {busy ? 'Analyzing resume' : 'Analyze resume'}
        </Button>
        <p className="flex items-center gap-1 text-sm text-text-muted">
          <Download className="size-3.5" aria-hidden="true" />
          Your original file stays saved until you delete it.
        </p>
      </div>
    </form>
  )
}
