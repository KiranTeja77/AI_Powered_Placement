import {
  BookOpen,
  Briefcase,
  Building2,
  ChartNoAxesColumn,
  ClipboardCheck,
  ClipboardList,
  Code,
  FileCode,
  FileText,
  FileUp,
  GraduationCap,
  LayoutDashboard,
  ListChecks,
  MessageSquare,
  Route,
  ScrollText,
  Settings,
  ShieldCheck,
  Target,
  ToggleRight,
  Trophy,
  User,
  UserCog,
  Users,
  UsersRound,
  Video,
  type LucideIcon,
} from 'lucide-react'
import { FEATURE } from '@/features/flags/keys'
import type { Role } from '@/lib/api/types'

export interface NavItem {
  label: string
  to: string
  icon: LucideIcon
  /** Only the exact path highlights this item (used for each role's overview). */
  end?: boolean
  /** Optional section heading above this item. */
  group?: string
  /** The feature flag this screen belongs to. The item is hidden while the flag is off. */
  feature?: string
}

export const NAV: Record<Role, NavItem[]> = {
  STUDENT: [
    { label: 'Overview', to: '/s', icon: LayoutDashboard, end: true },
    { label: 'Profile', to: '/s/profile', icon: User },
    { label: 'Roadmap', to: '/s/roadmap', icon: Route, feature: FEATURE.roadmap },
    {
      label: 'Resume analyzer',
      to: '/s/resume',
      icon: FileText,
      group: 'Prepare',
      feature: FEATURE.resumeAnalyzer,
    },
    { label: 'Career interests', to: '/s/career', icon: Target, feature: FEATURE.careerInterests },
    {
      label: 'Technical training',
      to: '/s/training/technical',
      icon: BookOpen,
      feature: FEATURE.catalogue,
    },
    {
      label: 'Non-technical training',
      to: '/s/training/non-technical',
      icon: MessageSquare,
      feature: FEATURE.catalogue,
    },
    {
      label: 'Assessments',
      to: '/s/assessments',
      icon: ClipboardCheck,
      group: 'Practice',
      feature: FEATURE.mockTests,
    },
    { label: 'Coding practice', to: '/s/practice', icon: Code, feature: FEATURE.codingPractice },
    { label: 'Progress', to: '/s/progress', icon: ChartNoAxesColumn, feature: FEATURE.results },
    { label: 'Interviews', to: '/s/interviews', icon: Video, feature: FEATURE.interviews },
    {
      label: 'Drives',
      to: '/s/drives',
      icon: Briefcase,
      group: 'Placements',
      feature: FEATURE.drives,
    },
    { label: 'Feedback', to: '/s/feedback', icon: MessageSquare, feature: FEATURE.mentoring },
  ],
  FACULTY: [
    { label: 'Overview', to: '/f', icon: LayoutDashboard, end: true },
    { label: 'Students', to: '/f/students', icon: GraduationCap, feature: FEATURE.mentoring },
    { label: 'Mentoring', to: '/f/mentoring', icon: UsersRound, feature: FEATURE.mentoring },
    {
      label: 'Question bank',
      to: '/f/questions',
      icon: ListChecks,
      group: 'Assessments',
      feature: FEATURE.questionBank,
    },
    {
      label: 'Assessments',
      to: '/f/assessments',
      icon: ClipboardList,
      feature: FEATURE.mockTests,
    },
    {
      label: 'Coding problems',
      to: '/f/problems',
      icon: Code,
      feature: FEATURE.codingAuthoring,
    },
    {
      label: 'Proctoring review',
      to: '/f/proctoring',
      icon: ShieldCheck,
      feature: FEATURE.proctoringReview,
    },
  ],
  TP_HEAD: [
    { label: 'Overview', to: '/tp', icon: LayoutDashboard, end: true },
    {
      label: 'Analytics',
      to: '/tp/analytics',
      icon: ChartNoAxesColumn,
      feature: FEATURE.analytics,
    },
    {
      label: 'Drives',
      to: '/tp/drives',
      icon: Briefcase,
      group: 'Recruitment',
      feature: FEATURE.drives,
    },
    { label: 'Placements', to: '/tp/placements', icon: Trophy, feature: FEATURE.placements },
    {
      label: 'Academic import',
      to: '/tp/academic-import',
      icon: FileUp,
      feature: FEATURE.academicImport,
    },
  ],
  ADMIN: [
    { label: 'Overview', to: '/admin', icon: LayoutDashboard, end: true },
    { label: 'Users', to: '/admin/users', icon: Users, group: 'Manage' },
    { label: 'Departments', to: '/admin/departments', icon: Building2 },
    { label: 'Roles and permissions', to: '/admin/roles', icon: UserCog },
    {
      label: 'Audit log',
      to: '/admin/audit',
      icon: ScrollText,
      group: 'System',
      feature: FEATURE.adminAudit,
    },
    {
      label: 'Coding problems',
      to: '/admin/problems',
      icon: Code,
      feature: FEATURE.codingAuthoring,
    },
    {
      label: 'Submissions',
      to: '/admin/submissions',
      icon: FileCode,
      feature: FEATURE.codingAuthoring,
    },
    { label: 'Features', to: '/admin/features', icon: ToggleRight },
    { label: 'Settings', to: '/admin/settings', icon: Settings, feature: FEATURE.adminSettings },
  ],
  RECRUITER: [{ label: 'Overview', to: '/r', icon: LayoutDashboard, end: true }],
}

/** The nav item whose path is the longest prefix of the given pathname. */
export function findNavItem(role: Role, pathname: string): NavItem | undefined {
  return NAV[role]
    .filter((item) => pathname === item.to || pathname.startsWith(`${item.to}/`))
    .sort((a, b) => b.to.length - a.to.length)[0]
}

/**
 * The nav items whose feature is on. A section heading belongs to the first item of its section; when
 * that item is hidden, the heading moves to the next visible item of the same section, and a section
 * with nothing visible shows no heading at all.
 */
export function visibleNav(
  items: NavItem[],
  has: (feature: string | undefined) => boolean,
): NavItem[] {
  const result: NavItem[] = []
  let heading: string | undefined
  for (const item of items) {
    if (item.group) heading = item.group
    if (!has(item.feature)) continue
    result.push(heading && item.group !== heading ? { ...item, group: heading } : item)
    heading = undefined
  }
  return result
}
