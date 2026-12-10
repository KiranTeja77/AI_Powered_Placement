import { RotateCw, UserCheck, UserX, Users } from 'lucide-react'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState } from '@/components/ErrorState'
import { StatusBadge } from '@/components/StatusBadge'
import { DepartmentLabel } from '@/components/table/DepartmentLabel'
import { PersonCell } from '@/components/table/PersonCell'
import { RelativeTime } from '@/components/table/RelativeTime'
import { RowActions, type RowAction } from '@/components/table/RowActions'
import { TableFooter } from '@/components/table/TableFooter'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { AdminUser, AdminUserPage } from '@/lib/api/admin-types'
import { ROLE_LABEL } from './schemas'

interface UsersTableProps {
  data: AdminUserPage | undefined
  pageSize: number
  loading: boolean
  error: boolean
  onRetry: () => void
  filtered: boolean
  selfId: string
  onToggle: (user: AdminUser) => void
  onResend: (user: AdminUser) => void
  /** The account whose invite is being sent right now, if any. */
  resendingId: string | null
  onPage: (page: number) => void
}

function StatusCell({ user }: { user: AdminUser }) {
  if (user.status === 'INACTIVE') return <StatusBadge tone="neutral" label="Inactive" />
  // An admin-created account that has not chosen a password yet cannot sign in.
  if (user.invitePending) return <StatusBadge tone="warning" label="Invite pending" />
  return <StatusBadge tone="success" label="Active" />
}

/** What can be done to one account. Deactivating asks for confirmation in a dialog. */
function actionsFor(
  user: AdminUser,
  selfId: string,
  resendingId: string | null,
  onToggle: (user: AdminUser) => void,
  onResend: (user: AdminUser) => void,
): RowAction[] {
  const active = user.status === 'ACTIVE'
  const actions: RowAction[] = []
  if (user.invitePending && active) {
    actions.push({
      label: resendingId === user.id ? 'Sending invite' : 'Resend invite',
      icon: RotateCw,
      disabled: resendingId === user.id,
      onSelect: () => onResend(user),
    })
  }
  if (active) {
    const self = user.id === selfId
    actions.push({
      label: self ? 'Deactivate (not your own account)' : 'Deactivate',
      icon: UserX,
      destructive: true,
      disabled: self,
      onSelect: () => onToggle(user),
    })
  } else {
    actions.push({ label: 'Activate', icon: UserCheck, onSelect: () => onToggle(user) })
  }
  return actions
}

/** The accounts on one page. Paging, filtering and search happen on the server. */
export function UsersTable({
  data,
  pageSize,
  loading,
  error,
  onRetry,
  filtered,
  selfId,
  onToggle,
  onResend,
  resendingId,
  onPage,
}: UsersTableProps) {
  if (!data && loading) {
    return (
      <div role="status" aria-label="Loading users" className="space-y-px p-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-[52px] w-full" />
        ))}
      </div>
    )
  }
  if (error && !data) return <ErrorState title="Users could not be loaded" onRetry={onRetry} />
  if (!data || data.items.length === 0) {
    return filtered ? (
      <p className="px-4 py-10 text-base text-text-muted">No users match these filters.</p>
    ) : (
      <EmptyState
        icon={Users}
        title="No users yet"
        description="Accounts appear here as students register and as you create staff accounts."
      />
    )
  }

  const actions = (u: AdminUser) => actionsFor(u, selfId, resendingId, onToggle, onResend)

  return (
    <>
      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-surface-muted">
              <TableHead>Name</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Department</TableHead>
              <TableHead>Roll no</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Last sign-in</TableHead>
              <TableHead className="w-12">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.items.map((u) => (
              <TableRow key={u.id} data-tall="true">
                <TableCell>
                  <PersonCell name={u.fullName} email={u.email} />
                </TableCell>
                <TableCell>{ROLE_LABEL[u.role] ?? u.role}</TableCell>
                <TableCell>
                  <DepartmentLabel department={u.department} />
                </TableCell>
                <TableCell className="font-mono text-sm">{u.rollNo ?? '—'}</TableCell>
                <TableCell>
                  <StatusCell user={u} />
                </TableCell>
                <TableCell>
                  <RelativeTime iso={u.lastLoginAt} />
                </TableCell>
                <TableCell className="text-right">
                  <RowActions label={u.fullName} actions={actions(u)} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="divide-y divide-border md:hidden">
        {data.items.map((u) => (
          <li key={u.id} className="space-y-2 px-4 py-3">
            <div className="flex items-start justify-between gap-2">
              <PersonCell name={u.fullName} email={u.email} />
              <RowActions label={u.fullName} actions={actions(u)} />
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-muted">
              <StatusCell user={u} />
              <span>{ROLE_LABEL[u.role] ?? u.role}</span>
              {u.department && <DepartmentLabel department={u.department} />}
              {u.rollNo && <span className="font-mono">{u.rollNo}</span>}
              <span>
                Last sign-in: <RelativeTime iso={u.lastLoginAt} />
              </span>
            </div>
          </li>
        ))}
      </ul>
      <TableFooter
        page={data.page}
        pageSize={pageSize}
        total={data.totalItems}
        onPrevious={() => onPage(Math.max(0, data.page - 1))}
        onNext={() => onPage(data.page + 1)}
      />
    </>
  )
}
