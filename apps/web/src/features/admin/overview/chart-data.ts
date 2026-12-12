import type { Role } from '@/lib/api/types'

/** Order and colour of the roles in every admin chart. One token per role, never colour alone. */
export const ROLE_SERIES: { role: Role; label: string; color: string }[] = [
  { role: 'STUDENT', label: 'Student', color: 'var(--chart-1)' },
  { role: 'FACULTY', label: 'Faculty', color: 'var(--chart-2)' },
  { role: 'TP_HEAD', label: 'T&P', color: 'var(--chart-3)' },
  { role: 'RECRUITER', label: 'Recruiter', color: 'var(--chart-4)' },
  { role: 'ADMIN', label: 'Admin', color: 'var(--chart-5)' },
]

const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })

/** "2026-12-07" as "7 Dec". The API's days are UTC calendar days, so they are read as UTC. */
export const formatDay = (iso: string) => day.format(new Date(`${iso}T00:00:00Z`))
