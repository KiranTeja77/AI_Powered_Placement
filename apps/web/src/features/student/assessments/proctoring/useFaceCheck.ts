import { useEffect, useRef, useState } from 'react'
import { FaceTracker, type FaceLandmarks } from './faceRules'

export type FaceCheckStatus = 'off' | 'starting' | 'running' | 'no-camera' | 'unavailable'

/** About one look a second, which is enough for rules measured in seconds. */
const LOOK_EVERY_MS = 1000
const MODEL = '/mediapipe/blaze_face_short_range.tflite'
const WASM = '/mediapipe/wasm'

interface Options {
  enabled: boolean
  /** Called with the type of event the rules produced. The picture never leaves this hook. */
  onEvent: (type: string) => void
}

export interface FaceCheck {
  status: FaceCheckStatus
  /** Attach to a small visible <video> so the student can see what the camera sees. */
  videoRef: React.RefObject<HTMLVideoElement | null>
}

/**
 * The camera check of a strict test. It opens the camera, looks for faces about once a second with
 * MediaPipe's face detector (loaded from this site, running in this browser) and passes only the event
 * names on. No frame, image or video is kept, uploaded or sent anywhere.
 */
export function useFaceCheck({ enabled, onEvent }: Options): FaceCheck {
  const video = useRef<HTMLVideoElement>(null)
  const [status, setStatus] = useState<FaceCheckStatus>(enabled ? 'starting' : 'off')
  const emit = useRef(onEvent)
  useEffect(() => {
    emit.current = onEvent
  }, [onEvent])

  useEffect(() => {
    if (!enabled) return
    let stopped = false
    let stream: MediaStream | null = null
    let timer: ReturnType<typeof setInterval> | undefined
    const tracker = new FaceTracker()

    async function run() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 320, height: 240 },
          audio: false,
        })
      } catch {
        if (!stopped) setStatus('no-camera')
        emit.current('camera_lost')
        return
      }
      if (stopped) return
      stream.getVideoTracks()[0]?.addEventListener('ended', () => emit.current('camera_lost'))
      const el = video.current
      if (!el) return
      el.srcObject = stream
      await el.play().catch(() => undefined)
      try {
        // Loaded only for strict tests, so other students never download the detector.
        const { FaceDetector, FilesetResolver } = await import('@mediapipe/tasks-vision')
        const fileset = await FilesetResolver.forVisionTasks(WASM)
        const detector = await FaceDetector.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: MODEL, delegate: 'CPU' },
          runningMode: 'VIDEO',
          minDetectionConfidence: 0.5,
        })
        if (stopped) {
          detector.close()
          return
        }
        setStatus('running')
        timer = setInterval(() => {
          if (el.readyState < 2) return
          const now = performance.now()
          const found = detector.detectForVideo(el, now).detections
          const faces: FaceLandmarks[] = found.map((d) => {
            const k = d.keypoints ?? []
            return {
              rightEye: { x: k[0]?.x ?? 0, y: k[0]?.y ?? 0 },
              leftEye: { x: k[1]?.x ?? 0, y: k[1]?.y ?? 0 },
              nose: { x: k[2]?.x ?? 0, y: k[2]?.y ?? 0 },
            }
          })
          tracker.observe(faces, now).forEach((type) => emit.current(type))
        }, LOOK_EVERY_MS)
      } catch {
        // The detector could not start. The student is not blamed for that; the banner says so.
        if (!stopped) setStatus('unavailable')
      }
    }
    void run()

    return () => {
      stopped = true
      clearInterval(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [enabled])

  return { status: enabled ? status : 'off', videoRef: video }
}
