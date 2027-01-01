import { useFeature } from '@/features/flags/useFeatures'
import { FEATURE } from '@/features/flags/keys'
import { zodResolver } from '@hookform/resolvers/zod'
import { CircleHelp, FileX, LayoutList, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState } from '@/components/ErrorState'
import { PageHeader } from '@/components/PageHeader'
import { Section } from '@/components/Section'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  usePublishAssessment,
  useQuestionBank,
  useSaveAssessment,
  useFacultyAssessment,
} from '@/lib/api/assessment-queries'
import { ApiError, describeError, isMissing } from '@/lib/api/errors'
import { DetailsSection } from './DetailsSection'
import { toInput, toValues } from './mapping'
import { PreviewDialog } from './PreviewDialog'
import { ProctoringFields } from './ProctoringFields'
import { QuestionPicker } from './QuestionPicker'
import { assessmentSchema, type AssessmentValues } from './schemas'
import { SectionsEditor } from './SectionsEditor'

const firstSection = () => ({ id: crypto.randomUUID(), name: '' })

const BLANK: AssessmentValues = {
  title: '',
  track: 'technical',
  departmentId: '',
  durationMinutes: '60',
  totalMarks: '',
  startsAt: '',
  endsAt: '',
  sections: [firstSection()],
  questions: [],
  fullScreenRequired: true,
  tabSwitchLogging: true,
  cameraRequired: false,
  microphoneRequired: false,
  warningThreshold: '3',
  maxAttempts: '1',
}

/** Create or edit an assessment, save it as a draft, or publish it to students. */
export default function AssessmentBuilderPage() {
  const { id } = useParams()
  const existing = useFacultyAssessment(id)
  const crumbs = [
    { label: 'Home', to: '/f' },
    { label: 'Assessments', to: '/f/assessments' },
    { label: id ? 'Edit assessment' : 'New assessment' },
  ]

  if (id && existing.isLoading) {
    return (
      <div role="status" aria-label="Loading assessment" className="max-w-4xl space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }
  if (id && existing.isError && !isMissing(existing.error)) {
    return (
      <>
        <PageHeader breadcrumbs={crumbs} title="Edit assessment" />
        <div className="max-w-3xl rounded-md border border-border bg-surface">
          <ErrorState
            title="This assessment could not be loaded"
            onRetry={() => void existing.refetch()}
          />
        </div>
      </>
    )
  }
  if (id && !existing.data) {
    return (
      <>
        <PageHeader breadcrumbs={crumbs} title="Edit assessment" />
        <div className="max-w-3xl rounded-md border border-border bg-surface">
          <EmptyState
            icon={FileX}
            title="Assessment not found"
            description="This assessment does not exist or belongs to someone else."
            action={
              <Link to="/f/assessments" className="text-base text-primary hover:underline">
                Back to assessments
              </Link>
            }
          />
        </div>
      </>
    )
  }
  const initial = existing.data ? toValues(existing.data) : BLANK
  return (
    <Builder
      key={id ?? 'new'}
      id={id}
      initial={initial}
      crumbs={crumbs}
      locked={existing.data ? !existing.data.editable : false}
      published={existing.data?.published ?? false}
    />
  )
}

interface BuilderProps {
  id?: string
  initial: AssessmentValues
  crumbs: { label: string; to?: string }[]
  locked: boolean
  published: boolean
}

function Builder({ id, initial, crumbs, locked, published }: BuilderProps) {
  const navigate = useNavigate()
  const bank = useQuestionBank({ status: 'approved' })
  const codingInTests = useFeature(FEATURE.codingInTests)
  const save = useSaveAssessment(id)
  const publish = usePublishAssessment()
  const [previewing, setPreviewing] = useState(false)
  const {
    register,
    control,
    handleSubmit,
    getValues,
    setValue,
    setError,
    formState: { errors },
  } = useForm<AssessmentValues>({ resolver: zodResolver(assessmentSchema), defaultValues: initial })
  const questions = useWatch({ control, name: 'questions' })
  const sections = useWatch({ control, name: 'sections' })
  const picked = new Set(questions.map((q) => q.id))
  const busy = save.isPending || publish.isPending

  const submit = (thenPublish: boolean) =>
    handleSubmit(async (values) => {
      try {
        const saved = await save.mutateAsync(toInput(values))
        if (thenPublish && !saved.published) {
          await publish.mutateAsync({ id: saved.id, publish: true })
        }
        toast.success(thenPublish ? 'Assessment published' : 'Draft saved')
        navigate('/f/assessments')
      } catch (error) {
        if (error instanceof ApiError && Object.keys(error.fieldErrors).length > 0) {
          for (const [field, message] of Object.entries(error.fieldErrors)) {
            setError(field as keyof AssessmentValues, { message })
          }
        } else {
          toast.error(`The assessment could not be saved. ${describeError(error)}`)
        }
      }
    })

  return (
    <>
      <PageHeader
        breadcrumbs={crumbs}
        title={id ? 'Edit assessment' : 'New assessment'}
        description="Set the details, choose questions and decide how the test is monitored."
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" type="button" onClick={() => setPreviewing(true)}>
              Preview
            </Button>
            {!published && (
              <Button
                variant="secondary"
                type="button"
                disabled={locked || busy}
                onClick={() => void submit(false)()}
              >
                Save draft
              </Button>
            )}
            <Button type="button" disabled={locked || busy} onClick={() => void submit(true)()}>
              {published ? 'Save changes' : 'Publish'}
            </Button>
          </div>
        }
      />
      {locked && (
        <p
          role="note"
          className="mb-4 max-w-4xl rounded-md border border-border bg-surface-muted px-3 py-2 text-base text-text"
        >
          Students have started this assessment, so it can no longer be changed. Unpublish it to
          stop new attempts, or create a copy.
        </p>
      )}
      <form
        id="assessment-form"
        noValidate
        onSubmit={(e) => e.preventDefault()}
        className="max-w-4xl"
      >
        <fieldset disabled={locked} className="min-w-0 space-y-6">
          <DetailsSection control={control} register={register} errors={errors} />
          <Section
            title="Sections"
            icon={LayoutList}
            tone="primary"
            description="Students meet the sections in this order."
          >
            <div className="p-4">
              <SectionsEditor
                control={control}
                register={register}
                errors={errors}
                questions={questions}
                onRemoveQuestion={(qid) =>
                  setValue(
                    'questions',
                    getValues('questions').filter((q) => q.id !== qid),
                  )
                }
              />
            </div>
          </Section>
          <Section
            title="Questions"
            icon={CircleHelp}
            tone="teal"
            description={
              codingInTests
                ? 'Pick approved questions from the bank. A coding question needs a practice problem.'
                : 'Pick approved questions from the bank. Coding questions need "Coding in mock tests" to be on.'
            }
          >
            <div className="p-4">
              <QuestionPicker
                bank={(bank.data?.items ?? []).filter(
                  (q) => q.type !== 'coding' || (codingInTests && !!q.problemId),
                )}
                loading={bank.isLoading}
                picked={picked}
                sections={sections.map((s, i) => ({
                  value: s.id,
                  label: s.name.trim() || `Section ${i + 1}`,
                }))}
                onAdd={(rows, sectionId) => {
                  const next = [
                    ...getValues('questions'),
                    ...rows.map((r) => ({ id: r.id, text: r.text, sectionId, marks: r.marks })),
                  ]
                  setValue('questions', next)
                  setValue('totalMarks', String(next.reduce((sum, q) => sum + q.marks, 0)))
                }}
              />
              {errors.questions?.message && (
                <p role="alert" className="mt-2 text-base text-danger-text">
                  {errors.questions.message}
                </p>
              )}
            </div>
          </Section>
          <Section title="Proctoring" icon={ShieldCheck} tone="teal">
            <div className="p-4">
              <ProctoringFields control={control} register={register} errors={errors} />
            </div>
          </Section>
        </fieldset>
      </form>
      <PreviewDialog open={previewing} onOpenChange={setPreviewing} values={getValues()} />
    </>
  )
}
