import { describe, expect, it } from 'vitest'
import { FaceTracker, turnRatio, type FaceLandmarks } from '../assessments/proctoring/faceRules'

// Made-up landmarks in a 0..1 frame. No picture of any person is used anywhere in these tests.
const facing: FaceLandmarks = {
  rightEye: { x: 0.4, y: 0.4 },
  leftEye: { x: 0.6, y: 0.4 },
  nose: { x: 0.5, y: 0.5 },
}
const turned: FaceLandmarks = { ...facing, nose: { x: 0.68, y: 0.5 } }

/** Feeds one frame a second for `seconds` seconds and collects every event given. */
function run(tracker: FaceTracker, faces: FaceLandmarks[], from: number, seconds: number) {
  const given: string[] = []
  for (let s = 0; s <= seconds; s++) given.push(...tracker.observe(faces, from + s * 1000))
  return given
}

describe('turnRatio', () => {
  it('is near zero facing the screen and large when the head is turned', () => {
    expect(turnRatio(facing)).toBeLessThan(0.05)
    expect(turnRatio(turned)).toBeGreaterThan(0.5)
  })
  it('treats eyes on top of each other as turned away', () => {
    const edge = { ...facing, leftEye: { x: 0.4, y: 0.4 } }
    expect(turnRatio(edge)).toBe(Number.POSITIVE_INFINITY)
  })
})

describe('FaceTracker', () => {
  it('gives nothing while one face looks at the screen', () => {
    expect(run(new FaceTracker(), [facing], 0, 60)).toEqual([])
  })

  it('reports no_face after three seconds, once for the whole episode', () => {
    const t = new FaceTracker()
    expect(run(t, [], 0, 2)).toEqual([])
    expect(run(t, [], 3000, 30)).toEqual(['no_face'])
  })

  it('reports it again only after a face has been seen in between', () => {
    const t = new FaceTracker()
    expect(run(t, [], 0, 5)).toEqual(['no_face'])
    expect(run(t, [facing], 10_000, 2)).toEqual([])
    expect(run(t, [], 20_000, 5)).toEqual(['no_face'])
  })

  it('reports multiple_faces after two seconds of more than one face', () => {
    const t = new FaceTracker()
    expect(run(t, [facing, facing], 0, 1)).toEqual([])
    expect(run(t, [facing, facing], 2000, 5)).toEqual(['multiple_faces'])
  })

  it('reports face_away only after more than five seconds of a turned head', () => {
    const t = new FaceTracker()
    expect(run(t, [turned], 0, 4)).toEqual([])
    expect(run(t, [turned], 5000, 5)).toEqual(['face_away'])
  })

  it('a short glance away that ends in time gives nothing', () => {
    const t = new FaceTracker()
    expect(run(t, [turned], 0, 3)).toEqual([])
    expect(run(t, [facing], 4000, 10)).toEqual([])
    expect(run(t, [turned], 20_000, 3)).toEqual([])
  })
})
