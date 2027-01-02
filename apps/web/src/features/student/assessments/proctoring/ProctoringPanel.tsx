import { CameraOff, Eye, Video } from 'lucide-react'
import type { ProctoringState } from '@/lib/api/assessment-types'
import { cn } from '@/lib/utils'
import type { FaceCheckStatus } from './useFaceCheck'
import type { Warning } from './useProctoring'

const LEVEL = { basic: 'Basic', strict: 'Strict', off: 'Off' } as const

interface ProctoringPanelProps {
  state: ProctoringState
  warnings: number
  warning: Warning | null
  cameraStatus: FaceCheckStatus
  videoRef: React.RefObject<HTMLVideoElement | null>
}

/**
 * Always in view during a proctored test: the level, the warnings so far, each new warning (announced to
 * screen readers) and what the camera sees. It says plainly that alerts are not proof.
 */
export function ProctoringPanel({
  state,
  warnings,
  warning,
  cameraStatus,
  videoRef,
}: ProctoringPanelProps) {
  const near = warnings >= state.warningLimit - 1
  return (
    <section
      aria-label="Proctoring"
      className="space-y-2 rounded-md border border-border bg-surface-muted px-3 py-2 text-sm text-text"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="flex items-start gap-2">
          <Eye className="mt-0.5 size-4 shrink-0 text-text-muted" aria-hidden="true" />
          <span>
            Proctoring: {LEVEL[state.level]}
            {state.cameraFallback && ' (camera not used)'}. Alerts are signals for review, not
            proof, and a person makes any decision.
          </span>
        </p>
        <p className={cn('font-medium tabular-nums', near ? 'text-danger-text' : 'text-text')}>
          Warnings {warnings} of {state.warningLimit}
          {state.autoSubmit && (
            <span className="font-normal text-text-muted">
              {' '}
              (the test is submitted at the limit)
            </span>
          )}
        </p>
      </div>
      {/* Read out at once when it changes, so a screen reader user is told as well. */}
      <p
        role="alert"
        aria-live="assertive"
        className={cn('text-base', warning ? 'text-warning-text' : 'sr-only')}
      >
        {warning && `Warning ${warning.count} of ${warning.limit}. ${warning.text}`}
      </p>
      {state.level === 'strict' && (
        <div className="flex items-center gap-3">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            aria-label="Your camera, shown only to you"
            className={cn(
              'h-14 w-[4.5rem] rounded-sm border border-border bg-surface object-cover',
              cameraStatus === 'running' || cameraStatus === 'starting' ? '' : 'hidden',
            )}
          />
          <p className="flex items-center gap-2 text-text-muted">
            {cameraStatus === 'no-camera' || cameraStatus === 'unavailable' ? (
              <CameraOff className="size-4" aria-hidden="true" />
            ) : (
              <Video className="size-4" aria-hidden="true" />
            )}
            {cameraStatus === 'starting' &&
              'Starting the camera check. Video stays on this device.'}
            {cameraStatus === 'running' &&
              'Camera check is on. Video stays on this device and is never sent.'}
            {cameraStatus === 'no-camera' && 'The camera is not available, and this was noted.'}
            {cameraStatus === 'unavailable' &&
              'The camera check could not start. You are not penalised for that.'}
          </p>
        </div>
      )}
    </section>
  )
}
