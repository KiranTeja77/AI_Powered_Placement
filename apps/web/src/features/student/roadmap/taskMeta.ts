import type { StatusTone } from '@/components/StatusBadge'
import type { RoadmapTask, TaskKind, TaskPriority } from '@/lib/api/roadmap-types'

export const KIND_LABEL: Record<TaskKind, string> = {
  learn: 'Learn',
  project: 'Project',
  practice: 'Practice',
  mock_test: 'Mock test',
  revision: 'Revision',
  resume_fix: 'Resume fix',
}

export const PRIORITY: Record<TaskPriority, { label: string; tone: StatusTone }> = {
  high: { label: 'High priority', tone: 'danger' },
  medium: { label: 'Medium priority', tone: 'warning' },
  low: { label: 'Low priority', tone: 'neutral' },
}

/** The page in this app where the task is done, when it has one. */
export function taskPath(task: Pick<RoadmapTask, 'kind' | 'ref'>): string | null {
  switch (task.kind) {
    case 'practice':
      return `/s/practice/coding/${task.ref}`
    case 'mock_test':
      return '/s/assessments'
    case 'resume_fix':
      return '/s/resume'
    default:
      return null
  }
}
