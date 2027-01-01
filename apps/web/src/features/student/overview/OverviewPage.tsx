import {
  Briefcase,
  CalendarClock,
  CircleCheckBig,
  ClipboardCheck,
  ListChecks,
  ListTodo,
} from 'lucide-react'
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
import { useUpcomingDrives, useWeeklyTasks } from '@/lib/api/pending'
import { formatDate, formatMinutes } from '@/lib/format'
import { Section } from '@/components/Section'
import { ChecklistPanel } from '../profile/ChecklistPanel'
import { useProfileChecklist } from '../profile/completeness'

function TasksSection() {
  const tasks = useWeeklyTasks()
  return (
    <Section
      title="This week's tasks"
      icon={ListChecks}
      tone="primary"
      action={
        <Link to="/s/roadmap" className="text-base text-primary hover:underline">
          Open roadmap
        </Link>
      }
    >
      {tasks.data.length === 0 ? (
        <EmptyState
          icon={ListTodo}
          title="No tasks this week"
          description="Your weekly plan will list what to practise and why, once it is generated."
        />
      ) : (
        <ul className="divide-y divide-border">
          {tasks.data.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-3 text-base">
              <span>{t.title}</span>
              <span className="text-text-muted">{formatMinutes(t.estimatedMinutes)}</span>
            </li>
          ))}
        </ul>
      )}
    </Section>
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
  const hasLeftColumn = has(FEATURE.roadmap) || has(FEATURE.results)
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
          <StatCard
            label="Tasks done this week"
            icon={CircleCheckBig}
            tone="success"
            value={null}
            hint="Once a plan exists"
          />
        </FeatureGate>
      </div>
      <div className={hasLeftColumn ? 'grid gap-6 lg:grid-cols-2' : 'max-w-3xl'}>
        {hasLeftColumn && (
          <div className="space-y-6">
            <FeatureGate flag={FEATURE.roadmap}>
              <TasksSection />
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
