import { Briefcase, CalendarClock, CircleCheckBig, ClipboardCheck, ListChecks } from 'lucide-react'
import { Link } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { StatCard } from '@/components/StatCard'
import { StatusBadge } from '@/components/StatusBadge'
import { useCurrentUser } from '@/features/auth/auth-context'
import { FeatureGate } from '@/features/flags/FeatureGate'
import { useFeatureState } from '@/features/flags/useFeatures'
import { FEATURE } from '@/features/flags/keys'
import { useLatestScores } from '@/lib/api/assessment-queries'
import { useUpcomingDrives } from '@/lib/api/pending'
import { useRoadmap } from '@/lib/api/roadmap-queries'
import { formatDate } from '@/lib/format'
import { Section } from '@/components/Section'
import { ChecklistPanel } from '../profile/ChecklistPanel'
import { useProfileChecklist } from '../profile/completeness'
import { RecommendationsCard } from '../roadmap/RecommendationsCard'

function TasksDoneCard() {
  const roadmap = useRoadmap()
  const week = roadmap.data?.weeks.find((w) => w.current)
  return (
    <StatCard
      label="Tasks done this week"
      icon={CircleCheckBig}
      tone="success"
      value={week ? `${week.doneCount} of ${week.taskCount}` : null}
      loading={roadmap.isLoading}
      hint={week ? 'From your roadmap' : 'Once a plan exists'}
    />
  )
}

function ScoresSection() {
  const scores = useLatestScores()
  return (
    <Section title="Latest scores" icon={ClipboardCheck} tone="teal">
      {(scores.data ?? []).length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="No scores yet"
          description="Scores from your assessments will appear here after you complete one."
        />
      ) : (
        <ul className="divide-y divide-border">
          {(scores.data ?? []).map((s) => (
            <li key={s.attemptId} className="flex justify-between gap-3 px-4 py-3">
              <span>{s.assessmentTitle}</span>
              <span className="tabular-nums">{s.percent}%</span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}

function DrivesSection() {
  const drives = useUpcomingDrives()
  return (
    <Section
      title="Upcoming drives"
      icon={Briefcase}
      tone="violet"
      action={
        <Link to="/s/drives" className="text-base text-primary hover:underline">
          All drives
        </Link>
      }
    >
      {drives.data.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="No upcoming drives"
          description="Campus drives you can apply to will appear here with their deadlines."
        />
      ) : (
        <ul className="divide-y divide-border">
          {drives.data.map((d) => (
            <li key={d.id} className="flex justify-between gap-3 px-4 py-3">
              <Link to={`/s/drives/${d.id}`} className="text-primary hover:underline">
                {d.company}, {d.role}
              </Link>
              <StatusBadge tone="neutral" label={`Closes ${formatDate(d.deadline)}`} />
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}

export default function OverviewPage() {
  const user = useCurrentUser()
  const { complete, total, loading } = useProfileChecklist()
  const { has } = useFeatureState()
  // With neither section on, the checklist takes the width instead of sitting in a half column.
  const hasLeftColumn = has(FEATURE.recommendations) || has(FEATURE.results)
  return (
    <>
      <PageHeader wide title="Overview" description={`Signed in as ${user.fullName}.`} />
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Profile completeness"
          icon={ListChecks}
          tone="primary"
          value={loading ? null : `${complete} of ${total}`}
          loading={loading}
          hint="Steps complete"
        />
        <FeatureGate flag={FEATURE.results}>
          <StatCard
            label="Latest score"
            icon={ClipboardCheck}
            tone="teal"
            value={null}
            hint="After your first assessment"
          />
        </FeatureGate>
        <FeatureGate flag={FEATURE.roadmap}>
          <TasksDoneCard />
        </FeatureGate>
      </div>
      <div className={hasLeftColumn ? 'grid gap-6 lg:grid-cols-2' : 'max-w-3xl'}>
        {hasLeftColumn && (
          <div className="space-y-6">
            <FeatureGate flag={FEATURE.recommendations}>
              <RecommendationsCard />
            </FeatureGate>
            <FeatureGate flag={FEATURE.results}>
              <ScoresSection />
            </FeatureGate>
          </div>
        )}
        <div className="space-y-6">
          <FeatureGate flag={FEATURE.drives}>
            <DrivesSection />
          </FeatureGate>
          <ChecklistPanel />
        </div>
      </div>
    </>
  )
}
