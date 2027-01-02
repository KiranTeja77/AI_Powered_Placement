import type { ProctoringLevel } from '@/lib/api/assessment-types'

/** What the student is told each time something is counted as a warning. */
export const WARNING_TEXT: Record<string, string> = {
  tab_hidden: 'You switched to another tab or window.',
  window_blur: 'The test window lost focus.',
  fullscreen_exit: 'You left full screen.',
  copy_attempt: 'Copying is turned off during this test.',
  paste_attempt: 'Pasting is turned off during this test.',
  context_menu: 'The right-click menu is turned off during this test.',
  no_face: 'No face was seen by the camera.',
  multiple_faces: 'More than one face was seen by the camera.',
  face_away: 'You looked away from the screen for more than five seconds.',
  camera_lost: 'The camera stopped working.',
}

/** The names teachers and students see in a list of events. */
export const EVENT_LABEL: Record<string, string> = {
  ...WARNING_TEXT,
  tab_visible: 'Returned to the test tab.',
  window_focus: 'Returned to the test window.',
  fullscreen_enter: 'Entered full screen.',
  second_session: 'The test was opened in another tab or device.',
  consent_given: 'Agreed to the monitoring.',
  camera_denied: 'Camera not available, so the basic level was used.',
}

/** In plain words, what a test at this level checks. The consent screen shows exactly this. */
export function checkedAt(level: ProctoringLevel): string[] {
  if (level === 'off') return []
  const basic = [
    'Whether this window stays in full screen.',
    'Whether you switch to another tab or window.',
    'Copying, cutting, pasting and right-clicking on questions.',
  ]
  return level === 'strict'
    ? [
        ...basic,
        'Through your camera, in this browser only: whether a face is visible, whether more than one is, and whether you look away for more than five seconds.',
      ]
    : basic
}

/** What is stored, and what never is. */
export function storedAt(level: ProctoringLevel): string[] {
  if (level === 'off') return []
  return [
    'Stored: the type of each event, the time it happened and the question number.',
    'Never stored or sent: video, pictures, audio, your screen or anything you type.',
  ]
}

/** A tab that holds this attempt, so a second tab can be told to pause. Survives a reload. */
const KEY = 'placewise.tab-session'

export function tabSessionId(): string {
  try {
    const kept = sessionStorage.getItem(KEY)
    if (kept) return kept
    const fresh = crypto.randomUUID()
    sessionStorage.setItem(KEY, fresh)
    return fresh
  } catch {
    return crypto.randomUUID()
  }
}

/** Copy, paste and right-click are blocked on questions; a code editor or a marked area may allow them. */
export function clipboardAllowed(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('[data-allow-clipboard]') !== null
}
