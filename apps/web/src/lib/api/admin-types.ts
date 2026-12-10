import type { Role } from './types'

export interface AdminUser {
  id: string
  email: string
  fullName: string
  role: Role
  status: 'ACTIVE' | 'INACTIVE'
  /** Created by an admin; the owner has not chosen a password yet. */
  invitePending: boolean
  department: { id: string; code: string; name: string } | null
  rollNo: string | null
  lastLoginAt: string | null
  createdAt: string
}

export interface AdminUserPage {
  items: AdminUser[]
  page: number
  size: number
  totalItems: number
  totalPages: number
  /** Accounts per role under the department, status and search filters. ALL is the total. */
  roleCounts: Record<string, number>
}

export interface AdminUserFilters {
  page: number
  size: number
  role: string
  departmentId: string
  status: string
  q: string
}

export type StaffRole = 'FACULTY' | 'TP_HEAD' | 'RECRUITER' | 'ADMIN'

export interface CreateUserInput {
  fullName: string
  email: string
  role: StaffRole
  departmentId?: string
}

export interface AdminOverview {
  totalUsers: number
  activeUsers: number
  inactiveUsers: number
  /** Active accounts whose owner has not yet chosen a password. */
  pendingInvites: number
  usersByRole: { role: Role; total: number; active: number }[]
}

/** Accounts created in one week (the Monday, UTC), per role. Every role is present. */
export interface SignupWeek {
  week: string
  counts: Record<Role, number>
}

export interface DepartmentCount {
  code: string
  name: string
  students: number
}

/** Distinct users who signed in on one day. */
export interface SignInDay {
  day: string
  users: number
}

export interface RecentSignIn {
  userId: string
  fullName: string
  role: Role
  signedInAt: string
}
