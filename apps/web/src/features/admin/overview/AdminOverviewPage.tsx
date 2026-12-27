import { MailPlus, UserCheck, UserMinus, Users } from 'lucide-react'
import { ErrorState } from '@/components/ErrorState'
import { PageHeader } from '@/components/PageHeader'
import { StatCard } from '@/components/StatCard'
import { useCurrentUser } from '@/features/auth/auth-context'
import { FeatureGate } from '@/features/flags/FeatureGate'
import { FEATURE } from '@/features/flags/keys'
import { useAdminOverview } from '../queries'
import { DepartmentBars } from './DepartmentBars'
import { RecentlyAdded, RecentSignIns } from './RecentLists'
import { RoleDonut } from './RoleDonut'
import { SignInChart } from './SignInChart'
import { SignupsChart } from './SignupsChart'

export default function AdminOverviewPage() {
  const me = useCurrentUser()
  const overview = useAdminOverview()
  const o = overview.data

  return (
    <>
      <PageHeader wide title="Overview" description={`Signed in as ${me.fullName}.`} />
      <div className="space-y-6">
        {overview.isError ? (
          <div className="rounded-md border border-border bg-surface">
            <ErrorState
              title="The overview could not be loaded"
              onRetry={() => void overview.refetch()}
            />
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Users"
              icon={Users}
              tone="primary"
              value={o?.totalUsers}
              loading={overview.isLoading}
            />
            <StatCard
              label="Active"
              icon={UserCheck}
              tone="teal"
              value={o?.activeUsers}
              loading={overview.isLoading}
            />
            <StatCard
              label="Inactive"
              icon={UserMinus}
              tone="accent"
              value={o?.inactiveUsers}
              loading={overview.isLoading}
            />
            <StatCard
              label="Invites pending"
              icon={MailPlus}
              tone="accent"
              value={o?.pendingInvites}
              hint="Staff who have not chosen a password"
              loading={overview.isLoading}
            />
          </div>
        )}
        <FeatureGate flag={FEATURE.adminCharts}>
          <SignupsChart />
          <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
            <RoleDonut
              overview={o}
              loading={overview.isLoading}
              error={overview.isError}
              onRetry={() => void overview.refetch()}
            />
            <DepartmentBars />
          </div>
          <SignInChart />
        </FeatureGate>
        <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
          <RecentlyAdded />
          <FeatureGate flag={FEATURE.adminCharts}>
            <RecentSignIns />
          </FeatureGate>
        </div>
      </div>
    </>
  )
}
