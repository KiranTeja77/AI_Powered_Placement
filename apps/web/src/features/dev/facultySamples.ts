/**
 * Labelled sample content for laying out the proctoring review in the component catalogue.
 * It is imported only by the development catalogue and never by an app route.
 */
import type { ProctorAttemptDetail, ProctorAttemptRow } from '@/lib/api/assessment-types'

const base = {
  assessmentId: 'sample',
  level: 'basic' as const,
  warningLimit: 5,
  autoSubmitted: false,
  exempt: false,
  status: 'submitted',
  startedAt: '2026-11-10T10:00:00Z',
}

export const SAMPLE_ATTEMPTS: ProctorAttemptRow[] = [
  {
    ...base,
    id: 'a1',
    assessmentTitle: 'Sample aptitude test',
    studentName: 'Sample Student A',
    rollNo: '21CS101',
    warnings: 4,
    eventCount: 5,
    outcome: null,
  },
  {
    ...base,
    id: 'a2',
    assessmentTitle: 'Sample aptitude test',
    studentName: 'Sample Student B',
    rollNo: '21CS102',
    warnings: 1,
    eventCount: 2,
    outcome: null,
  },
  {
    ...base,
    id: 'a3',
    assessmentTitle: 'Sample core CS test',
    studentName: 'Sample Student C',
    rollNo: '21EC103',
    warnings: 0,
    eventCount: 1,
    outcome: 'no_issue',
  },
]

export const SAMPLE_DETAIL: ProctorAttemptDetail = {
  attempt: SAMPLE_ATTEMPTS[0]!,
  autoReason: null,
  note: null,
  countsByType: { fullscreen_exit: 2, tab_hidden: 1, paste_attempt: 1, camera_lost: 1 },
  events: [
    { id: 'e1', type: 'fullscreen_exit', at: '2026-11-10T10:12:04Z', questionNo: 3, counted: true },
    { id: 'e2', type: 'tab_hidden', at: '2026-11-10T10:14:40Z', questionNo: 4, counted: true },
    { id: 'e3', type: 'camera_lost', at: '2026-11-10T10:21:09Z', questionNo: 6, counted: true },
    { id: 'e4', type: 'paste_attempt', at: '2026-11-10T10:30:51Z', questionNo: 8, counted: true },
    { id: 'e5', type: 'fullscreen_exit', at: '2026-11-10T10:41:30Z', questionNo: 9, counted: true },
  ],
}
