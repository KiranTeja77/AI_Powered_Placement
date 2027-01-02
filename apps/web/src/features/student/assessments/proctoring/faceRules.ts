/**
 * The rules that turn what the face detector sees, about once a second, into events. Pure code with no
 * browser in it, so it is tested with made-up detections: no picture of a real person is needed.
 */

export interface Point {
  x: number
  y: number
}

/** Six landmarks of a detected face, as MediaPipe's short-range face detector gives them. */
export interface FaceLandmarks {
  rightEye: Point
  leftEye: Point
  nose: Point
}

export type FaceEvent = 'no_face' | 'multiple_faces' | 'face_away'

export interface FaceRuleOptions {
  /** No face for this long is an event. */
  noFaceMs: number
  /** More than one face for this long is an event. */
  multipleMs: number
  /** Looking away for longer than this is an event. */
  awayMs: number
  /** How far the nose sits from the middle of the eyes, in eye distances, before a head counts as turned. */
  awayRatio: number
}

export const DEFAULT_RULES: FaceRuleOptions = {
  noFaceMs: 3000,
  multipleMs: 2000,
  awayMs: 5000,
  awayRatio: 0.5,
}

/** How far the nose is from the middle of the eyes, measured in eye distances. Near zero facing the screen. */
export function turnRatio(face: FaceLandmarks): number {
  const eyeDistance = Math.abs(face.rightEye.x - face.leftEye.x)
  if (eyeDistance < 0.01) return Number.POSITIVE_INFINITY
  const middle = (face.rightEye.x + face.leftEye.x) / 2
  return Math.abs(face.nose.x - middle) / eyeDistance
}

/**
 * Follows the detector's answers over time. Each kind of event is given once per episode: a long stretch
 * without a face is one event, not one a second, and can happen again only after the problem has cleared.
 */
export class FaceTracker {
  private since: Record<FaceEvent, number | null> = {
    no_face: null,
    multiple_faces: null,
    face_away: null,
  }
  private given: Record<FaceEvent, boolean> = {
    no_face: false,
    multiple_faces: false,
    face_away: false,
  }

  private readonly rules: FaceRuleOptions

  constructor(rules: FaceRuleOptions = DEFAULT_RULES) {
    this.rules = rules
  }

  /** `faces` are the faces seen in one frame; `now` is in milliseconds. Returns the events that became due. */
  observe(faces: FaceLandmarks[], now: number): FaceEvent[] {
    const away = faces.length === 1 && turnRatio(faces[0]!) > this.rules.awayRatio
    return [
      this.track('no_face', faces.length === 0, now, this.rules.noFaceMs),
      this.track('multiple_faces', faces.length > 1, now, this.rules.multipleMs),
      this.track('face_away', away, now, this.rules.awayMs),
    ].filter((e): e is FaceEvent => e !== null)
  }

  private track(kind: FaceEvent, active: boolean, now: number, after: number): FaceEvent | null {
    if (!active) {
      this.since[kind] = null
      this.given[kind] = false
      return null
    }
    this.since[kind] ??= now
    if (!this.given[kind] && now - (this.since[kind] ?? now) >= after) {
      this.given[kind] = true
      return kind
    }
    return null
  }
}
