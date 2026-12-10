const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' })
const dateTime = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

export const formatDate = (iso: string) => date.format(new Date(iso))
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso))

/** 3725 becomes "1:02:05"; 125 becomes "2:05". For countdowns and time spent. */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`
}

/** 95 becomes "1 h 35 min"; 45 becomes "45 min". */
export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

export const percent = (part: number, whole: number): number =>
  whole === 0 ? 0 : Math.round((part / whole) * 100)

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/**
 * "just now", "12 minutes ago", "2 hours ago", "Yesterday", "3 days ago". Older than about a
 * month falls back to the date, because "47 days ago" is harder to read than a date.
 */
export function formatRelative(iso: string, now: number = Date.now()): string {
  const then = new Date(iso).getTime()
  const diff = now - then
  if (diff < 0) return formatDate(iso)
  if (diff < MINUTE) return 'Just now'
  if (diff < HOUR) {
    const n = Math.floor(diff / MINUTE)
    return `${n} ${n === 1 ? 'minute' : 'minutes'} ago`
  }
  const startOfToday = new Date(now).setHours(0, 0, 0, 0)
  if (then >= startOfToday) {
    const n = Math.floor(diff / HOUR)
    return `${n} ${n === 1 ? 'hour' : 'hours'} ago`
  }
  if (then >= startOfToday - DAY) return 'Yesterday'
  if (diff < 30 * DAY) return `${Math.floor((startOfToday - then) / DAY) + 1} days ago`
  return formatDate(iso)
}
