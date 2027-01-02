/** The roadmap as the API returns it (`/api/v1/student/roadmap`). */

export type TaskKind = 'learn' | 'project' | 'practice' | 'mock_test' | 'revision' | 'resume_fix'
export type TaskPriority = 'high' | 'medium' | 'low'

export interface TaskLink {
  title: string
  url: string
  /** A page of this app, not another site. */
  internal: boolean
}

export interface RoadmapTask {
  id: string
  kind: TaskKind
  ref: string
  title: string
  /** Why the task is in the plan. Every task explains itself. */
  reason: string
  priority: TaskPriority
  minutes: number
  links: TaskLink[]
  status: 'planned' | 'done'
  /** `auto` when the student's own activity showed it was done; those cannot be unticked. */
  doneBy: 'auto' | 'manual' | null
  doneAt: string | null
  /** The week it was planned for before a re-plan moved it. */
  movedFrom: number | null
}

export interface RoadmapWeek {
  week: number
  startsOn: string
  current: boolean
  plannedMinutes: number
  doneMinutes: number
  taskCount: number
  doneCount: number
  tasks: RoadmapTask[]
}

export interface RoadmapSettings {
  weeklyHours: number
  targetDate: string | null
  startsOn: string
  currentWeek: number
  totalWeeks: number
}

export interface RoadmapNotes {
  summary: string | null
  weekTips: { week: number; tip: string }[]
  /** Pieces of the model's answer that failed a check and were removed. */
  dropped: number
  at: string | null
}

export interface Roadmap {
  configured: boolean
  settings: RoadmapSettings | null
  weeks: RoadmapWeek[]
  doneCount: number
  taskCount: number
  /** Tasks that did not fit in the weeks before the target date. */
  unscheduled: number
  /** A newer resume analysis exists than the one this plan was made from. */
  outdated: boolean
  notes: RoadmapNotes | null
  notesAvailable: boolean
  notesLeftToday: number
}

export interface Recommendation {
  taskId: string
  kind: TaskKind
  title: string
  reason: string
  priority: TaskPriority
  minutes: number
  week: number
  overdue: boolean
  /** Where to do it, a path in this app. */
  to: string
}

export type NotesStatus =
  'ok' | 'disabled' | 'unavailable' | 'rate_limited' | 'nothing_usable' | 'nothing_to_note'

export interface NotesAnswer {
  status: NotesStatus
  view: Roadmap
}

export interface RoadmapSetup {
  weeklyHours: number
  targetDate?: string
}
