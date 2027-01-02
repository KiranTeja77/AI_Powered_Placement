import { Video } from 'lucide-react'
import { Section } from '@/components/Section'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { DeviceCheck } from './DeviceCheck'
import type { MediaCheck } from './useMediaCheck'

interface CameraStepProps {
  check: MediaCheck
  done: boolean
  fallbackAllowed: boolean
  withoutCamera: boolean
  onContinueWithout: () => void
}

/** The camera step of a strict test, with the teacher's fallback to the basic level when it is allowed. */
export function CameraStep({
  check,
  done,
  fallbackAllowed,
  withoutCamera,
  onContinueWithout,
}: CameraStepProps) {
  const failed =
    check.status !== 'idle' && check.status !== 'requesting' && check.status !== 'ready'
  return (
    <Section
      title="3. Camera"
      icon={Video}
      tone="primary"
      action={
        <StatusBadge tone={done ? 'success' : 'neutral'} label={done ? 'Done' : 'Not done'} />
      }
    >
      <DeviceCheck check={check} microphone={false} />
      {failed && fallbackAllowed && (
        <div className="space-y-2 border-t border-border p-4">
          <p className="text-base text-text">
            Your teacher allows this test at the basic level when the camera is not available. The
            camera is then not checked, and your teacher can see that.
          </p>
          <Button
            variant="secondary"
            size="sm"
            disabled={withoutCamera}
            onClick={onContinueWithout}
          >
            {withoutCamera ? 'Continuing without the camera' : 'Continue without the camera'}
          </Button>
        </div>
      )}
      {failed && !fallbackAllowed && (
        <p className="border-t border-border p-4 text-base text-text-muted">
          This test needs the camera. If you cannot use one, ask your teacher to allow an exemption
          or the basic level.
        </p>
      )}
    </Section>
  )
}
