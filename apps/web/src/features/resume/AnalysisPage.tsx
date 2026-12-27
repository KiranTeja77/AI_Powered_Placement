import { FileX } from 'lucide-react'
import { Printer } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState } from '@/components/ErrorState'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ApiError, describeError } from '@/lib/api/errors'
import type { AnalysisDetail } from '@/lib/api/resume-types'
import { useCurrentUser } from '@/features/auth/auth-context'
import { FEATURE } from '@/features/flags/keys'
import { useFeature } from '@/features/flags/useFeatures'
import { DeleteAnalysisDialog } from './DeleteAnalysisDialog'
import { EditBar } from './EditBar'
import { EditLockContext } from './editLock'
import { FoundFacts } from './FoundFacts'
import { OutdatedNotice } from './OutdatedNotice'
import { SourceFileNote } from './SourceFileNote'
import { formatDateTime, formatPercent } from './format'
import { BestFitSection } from './report/BestFitSection'
import { PrintReport } from './report/PrintReport'
import { ReportTabs } from './report/ReportTabs'
import { RoleAdviceCard } from './report/RoleAdviceCard'
import { ResumePanel } from './report/ResumePanel'
import type { Focus } from './report/ResumeViewer'
import { ScoreHeader } from './report/ScoreHeader'
import { useProgress } from './report/useProgress'
import { useAnalysis, useUpdateSkills } from './queries'
import { useSkillEdits } from './useSkillEdits'

const UNAVAILABLE =
  'Resume analysis is temporarily unavailable. Your changes are still here, so try saving again in a moment.'
const CRUMBS = [
  { label: 'Home', to: '/s' },
  { label: 'Resume analyzer', to: '/s/resume' },
]

function AnalysisSkeleton() {
  return (
    <div role="status" aria-label="Loading analysis" className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
      <Skeleton className="h-96 w-full" />
    </div>
  )
}

/** The analysis and the controls to correct it. Remounted after each save so its state is fresh. */
function AnalysisView({ detail }: { detail: AnalysisDetail }) {
  const editing = useSkillEdits(detail)
  const update = useUpdateSkills(detail.id)
  const navigate = useNavigate()
  const me = useCurrentUser()
  const progress = useProgress(detail)
  const bestFitOn = useFeature(FEATURE.resumeBestFit)
  const [error, setError] = useState<string | null>(null)
  const [focus, setFocus] = useState<Focus | null>(null)
  const [panelOpen, setPanelOpen] = useState(false)
  const removed = useMemo(() => new Set(editing.state.removed), [editing.state.removed])
  // Fit does not depend on the skills, so it is read from the analyzer's own answer: the
  // recalculated roles after an edit do not carry it.
  const fits = useMemo(
    () =>
      new Map(
        detail.result.roles.flatMap((r) =>
          typeof r.semanticFit === 'number' ? [[r.roleId, r.semanticFit] as const] : [],
        ),
      ),
    [detail.result.roles],
  )

  // The highlighted place fades after a moment.
  useEffect(() => {
    if (!focus) return
    const timer = setTimeout(() => setFocus(null), 1600)
    return () => clearTimeout(timer)
  }, [focus])
  const locate = (start: number, end: number) => {
    setPanelOpen(true)
    setFocus({ start, end, nonce: Date.now() })
  }

  const save = async (payload = editing.payload) => {
    setError(null)
    try {
      const saved = await update.mutateAsync(payload)
      const top = [...saved.effective.roles].sort((a, b) => b.score - a.score)[0]
      toast(
        top ? `Changes saved. ${top.name} is now ${formatPercent(top.score)}.` : 'Changes saved.',
      )
    } catch (e) {
      setError(e instanceof ApiError && e.status === 503 ? UNAVAILABLE : describeError(e))
    }
  }

  const { result } = detail
  return (
    <EditLockContext value={detail.outdated === true}>
      <PageHeader
        wide
        breadcrumbs={[...CRUMBS, { label: 'Analysis' }]}
        title="Resume analysis"
        description={`Analyzed ${formatDateTime(detail.createdAt)}, ${result.textLength.toLocaleString('en-US')} characters, analyzer version ${result.engineVersion}.`}
        action={
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer /> Download report
            </Button>
            <DeleteAnalysisDialog id={detail.id} onDeleted={() => navigate('/s/resume')} />
          </div>
        }
      />
      <div className="space-y-6 pb-4 print:hidden">
        {detail.outdated && <OutdatedNotice detail={detail} />}
        {detail.sourceFile && <SourceFileNote file={detail.sourceFile} />}
        {detail.edits !== null && (
          <p className="text-base text-text-muted">Recalculated with your changes.</p>
        )}
        {bestFitOn && (
          <>
            <BestFitSection detail={detail} />
            <RoleAdviceCard detail={detail} />
          </>
        )}
        <ScoreHeader
          roles={detail.effective.roles}
          quality={result.quality}
          progress={progress}
          fits={fits}
        />
        {!bestFitOn && <RoleAdviceCard detail={detail} />}
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <ResumePanel
            text={detail.text}
            skills={result.skills}
            removed={removed}
            focus={focus}
            open={panelOpen}
            onToggle={() => setPanelOpen((o) => !o)}
          />
          <ReportTabs
            detail={detail}
            editing={editing}
            removed={removed}
            fits={fits}
            onLocate={locate}
          />
        </div>
        <FoundFacts fields={result.fields} sections={result.sections} />
      </div>
      <PrintReport detail={detail} studentName={me.fullName} />
      <EditBar
        dirty={editing.dirty}
        hasSavedEdits={editing.hasSavedEdits}
        saving={update.isPending}
        error={error}
        onSave={() => void save()}
        onDiscard={() => {
          setError(null)
          editing.discard()
        }}
        onReset={() => void save({ confirmedSkillIds: [], removedSkillIds: [], addedSkillIds: [] })}
      />
    </EditLockContext>
  )
}

export default function AnalysisPage() {
  const { id = '' } = useParams()
  const query = useAnalysis(id)

  if (query.isLoading) {
    return (
      <>
        <PageHeader breadcrumbs={[...CRUMBS, { label: 'Analysis' }]} title="Resume analysis" />
        <AnalysisSkeleton />
      </>
    )
  }

  const missing = query.error instanceof ApiError && [403, 404].includes(query.error.status)
  if (missing) {
    return (
      <>
        <PageHeader breadcrumbs={[...CRUMBS, { label: 'Analysis' }]} title="Resume analysis" />
        <div className="max-w-4xl rounded-md border border-border bg-surface">
          <EmptyState
            icon={FileX}
            title="Analysis not found"
            description="It may have been removed, or it belongs to another account."
            action={
              <Button asChild variant="secondary">
                <Link to="/s/resume">Back to the resume analyzer</Link>
              </Button>
            }
          />
        </div>
      </>
    )
  }

  if (query.isError || !query.data) {
    return (
      <>
        <PageHeader breadcrumbs={[...CRUMBS, { label: 'Analysis' }]} title="Resume analysis" />
        <div className="max-w-4xl rounded-md border border-border bg-surface">
          <ErrorState
            title="This analysis could not be loaded"
            message={describeError(query.error)}
            onRetry={() => void query.refetch()}
          />
        </div>
      </>
    )
  }

  // Restart the view only when the analysis itself changed (a saved edit). The instant is compared as a
  // number, so the same time written with more or fewer decimals does not count as a change.
  const version = `${query.data.id}:${Date.parse(query.data.updatedAt)}`
  return <AnalysisView key={version} detail={query.data} />
}
