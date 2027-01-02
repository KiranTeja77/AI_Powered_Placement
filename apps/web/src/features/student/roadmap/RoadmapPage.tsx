import { Route } from 'lucide-react'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState } from '@/components/ErrorState'
import { PageHeader } from '@/components/PageHeader'
import { Section } from '@/components/Section'
import { Skeleton } from '@/components/ui/skeleton'
import { useFeatureState } from '@/features/flags/useFeatures'
import { FEATURE } from '@/features/flags/keys'
import { useRoadmap } from '@/lib/api/roadmap-queries'
import { PlanView } from './PlanView'
import { SetupForm } from './SetupForm'

export default function RoadmapPage() {
  const roadmap = useRoadmap()
  const { has } = useFeatureState()

  let body
  if (roadmap.isLoading) {
    body = (
      <div role="status" aria-label="Loading plan" className="space-y-3">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    )
  } else if (roadmap.isError || !roadmap.data) {
    body = (
      <ErrorState title="Your plan could not be loaded" onRetry={() => void roadmap.refetch()} />
    )
  } else if (!roadmap.data.configured) {
    body = (
      <Section title="Set up your plan" icon={Route} tone="primary" bodyClassName="p-4">
        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <EmptyState
              icon={Route}
              title="No plan yet"
              description="Tell us how much time you have. The plan comes from your resume gaps, your test results and the coding topics you have not solved, and every task says why it is there."
            />
          </div>
          <SetupForm />
        </div>
      </Section>
    )
  } else {
    body = <PlanView roadmap={roadmap.data} showNotes={has(FEATURE.aiPlan)} />
  }

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Home', to: '/s' }, { label: 'Roadmap' }]}
        title="Roadmap"
        description="A week-by-week plan built from your resume gaps, your test results and your coding practice."
      />
      <div className="max-w-4xl">{body}</div>
    </>
  )
}
