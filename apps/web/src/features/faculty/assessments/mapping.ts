import type { AssessmentInput, FacultyAssessmentDetail } from '@/lib/api/assessment-types'
import { ALL_DEPARTMENTS, type AssessmentValues } from './schemas'

/** `datetime-local` boxes hold a local time without a zone; the API wants an exact instant. */
const toInstant = (local: string) => new Date(local).toISOString()

function toLocal(instant: string): string {
  const d = new Date(instant)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function toInput(v: AssessmentValues): AssessmentInput {
  return {
    title: v.title.trim(),
    track: v.track,
    departmentId: v.departmentId === ALL_DEPARTMENTS ? null : v.departmentId,
    durationMinutes: Number(v.durationMinutes),
    totalMarks: Number(v.totalMarks),
    startsAt: toInstant(v.startsAt),
    endsAt: toInstant(v.endsAt),
    sections: v.sections.map((s) => ({ id: s.id, name: s.name.trim() })),
    questions: v.questions.map((q) => ({
      questionId: q.id,
      sectionId: q.sectionId,
      marks: q.marks,
    })),
    proctoring: {
      level: v.proctoringLevel,
      warningThreshold: Number(v.warningThreshold),
      autoSubmit: v.proctoringLevel !== 'off' && v.autoSubmit,
      allowBasicFallback: v.proctoringLevel === 'strict' && v.allowBasicFallback,
      // What older versions stored; the server keeps these in step with the level.
      fullScreenRequired: v.proctoringLevel !== 'off',
      tabSwitchLogging: v.proctoringLevel !== 'off',
      cameraRequired: v.proctoringLevel === 'strict',
      microphoneRequired: false,
    },
    maxAttempts: Number(v.maxAttempts),
  }
}

export function toValues(a: FacultyAssessmentDetail): AssessmentValues {
  return {
    title: a.title,
    track: a.track,
    departmentId: a.departmentId ?? ALL_DEPARTMENTS,
    durationMinutes: String(a.durationMinutes),
    totalMarks: String(a.totalMarks),
    startsAt: toLocal(a.startsAt),
    endsAt: toLocal(a.endsAt),
    sections: a.sections,
    questions: a.questions.map((q) => ({
      id: q.questionId,
      text: q.text,
      sectionId: q.sectionId,
      marks: q.marks,
    })),
    proctoringLevel: a.proctoring.level,
    autoSubmit: a.proctoring.autoSubmit,
    allowBasicFallback: a.proctoring.allowBasicFallback,
    warningThreshold: String(a.proctoring.warningThreshold),
    maxAttempts: String(a.maxAttempts),
  }
}
