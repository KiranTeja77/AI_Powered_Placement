import { LogIn, UserPlus } from 'lucide-react'
import type { ReactNode } from 'react'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState } from '@/components/ErrorState'
import { Section } from '@/components/Section'
import { PersonCell } from '@/components/table/PersonCell'
import { RelativeTime } from '@/components/table/RelativeTime'
import { Skeleton } from '@/components/ui/skeleton'
import { useAdminUsers, useRecentSignIns } from '../queries'
import { ROLE_LABEL } from '../users/schemas'

const FIRST_FIVE = { page: 0, size: 5, role: '', departmentId: '', status: '', q: '' }

function Rows({
  loading,
  error,
  onRetry,
  empty,
  children,
  label,
}: {
  loading: boolean
  error: boolean
  onRetry: () => void
  empty: ReactNode | null
  children: ReactNode
  label: string
}) {
  if (loading)
    return (
      <div role="status" aria-label={`Loading ${label}`} className="space-y-3 p-4">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-8 w-full" />
        ))}
      </div>
    )
  if (error) return <ErrorState onRetry={onRetry} />
  if (empty) return <>{empty}</>
  return <ul className="divide-y divide-border">{children}</ul>
}

export function RecentlyAdded() {
  const q = useAdminUsers(FIRST_FIVE)
  const items = q.data?.items ?? []
  return (
    <Section
      title="Recently added"
      icon={UserPlus}
      tone="primary"
      description="The newest accounts."
    >
      <Rows
        loading={q.isLoading}
        error={q.isError}
        onRetry={() => void q.refetch()}
        label="recently added accounts"
        empty={
          items.length === 0 ? (
            <EmptyState
              icon={UserPlus}
              title="No accounts yet"
              description="New accounts appear here as soon as they are created."
            />
          ) : null
        }
      >
        {items.map((u) => (
          <li key={u.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <PersonCell name={u.fullName} email={u.email} />
            <div className="shrink-0 text-right text-sm text-text-muted">
              <p>{ROLE_LABEL[u.role] ?? u.role}</p>
              <RelativeTime iso={u.createdAt} />
            </div>
          </li>
        ))}
      </Rows>
    </Section>
  )
}

export function RecentSignIns() {
  const q = useRecentSignIns()
  const items = q.data ?? []
  return (
    <Section
      title="Recent sign-ins"
      icon={LogIn}
      tone="teal"
      description="The last time each person signed in."
    >
      <Rows
        loading={q.isLoading}
        error={q.isError}
        onRetry={() => void q.refetch()}
        label="recent sign-ins"
        empty={
          items.length === 0 ? (
            <EmptyState
              icon={LogIn}
              title="No sign-ins yet"
              description="Sign-ins are recorded from now on and appear here, newest first."
            />
          ) : null
        }
      >
        {items.map((s) => (
          <li key={s.userId} className="flex items-center justify-between gap-3 px-4 py-3">
            <PersonCell name={s.fullName} email={ROLE_LABEL[s.role] ?? s.role} />
            <div className="shrink-0 text-sm text-text-muted">
              <RelativeTime iso={s.signedInAt} />
            </div>
          </li>
        ))}
      </Rows>
    </Section>
  )
}
