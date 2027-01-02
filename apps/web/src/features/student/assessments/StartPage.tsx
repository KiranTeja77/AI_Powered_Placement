import { ClipboardList, ListChecks, Maximize, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { PageHeader } from '@/components/PageHeader'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { studentApi } from '@/lib/api/assessment-api'
import type { ProctoringLevel } from '@/lib/api/assessment-types'
import { describeError } from '@/lib/api/errors'
import { FEATURE } from '@/features/flags/keys'
import { useFeature } from '@/features/flags/useFeatures'
import { useAssessment } from '@/lib/api/assessment-queries'
import { formatDateTime, formatMinutes } from '@/lib/format'
import { Section } from '@/components/Section'
import { CameraStep } from './CameraStep'
import { FullscreenStep } from './FullscreenStep'
import { MonitoringDisclosure } from './MonitoringDisclosure'
import { useFullscreen } from './useFullscreen'
import { useMediaCheck } from './useMediaCheck'

const RULES = [
  'The timer starts when you press Start and keeps running if you leave the page.',
  'Your answers are saved as you go. If the page reloads, open the assessment again to continue.',
  'You can move between questions, change answers and mark questions for review until you submit.',
  'Submitting ends the attempt. Questions you did not answer get no marks.',
  'When the time is up the attempt is submitted for you with the answers saved so far.',
  'Do not use notes, other people or other websites unless the instructions for this assessment allow it.',
]

const MONITORED_RULE = 'Stay on this tab, in full screen, for the whole assessment.'
const STRICT_RULE = 'Keep your face in view of the camera. The check runs in this browser only.'

function Done({ done }: { done: boolean }) {
  return <StatusBadge tone={done ? 'success' : 'neutral'} label={done ? 'Done' : 'Not done'} />
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-text-muted">{label}</dt>
      <dd className="text-base text-text">{value}</dd>
    </div>
  )
}

/** Everything a student does before a test: read the rules, consent, check the camera, go full screen. */
export default function StartPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const query = useAssessment(id)
  const assessment = query.data
  const proctoringOn = useFeature(FEATURE.proctoring)
  const cameraOn = useFeature(FEATURE.cameraCheck)
  // The level this student will really get: the test's level, limited by the flags that are on.
  const level: ProctoringLevel = !proctoringOn
    ? 'off'
    : assessment?.proctoring.level === 'strict' && !cameraOn
      ? 'basic'
      : (assessment?.proctoring.level ?? 'off')
  const monitored = level !== 'off'
  const strict = level === 'strict'
  const fallbackAllowed = assessment?.proctoring.allowBasicFallback === true
  const [consented, setConsented] = useState(false)
  const [withoutCamera, setWithoutCamera] = useState(false)
  const [starting, setStarting] = useState(false)
  const media = useMediaCheck({ audio: false })
  const fullscreen = useFullscreen()

  const cameraDone = media.status === 'ready' || (withoutCamera && fallbackAllowed)
  const remaining = [
    !assessment && 'wait for the assessment to load',
    monitored && !consented && 'agree to monitoring',
    strict && !cameraDone && 'check your camera',
    monitored && !fullscreen.active && 'enter full screen',
  ].filter((x): x is string => Boolean(x))
  const ready = remaining.length === 0

  // The server records the consent and the camera result, and refuses a proctored start without them.
  async function begin() {
    setStarting(true)
    try {
      await studentApi.start(
        id,
        monitored ? { consent: true, camera: withoutCamera ? 'denied' : 'ok' } : undefined,
      )
      media.stop()
      navigate(`/s/assessments/${id}/take`)
    } catch (error) {
      setStarting(false)
      toast.error(`The assessment could not be started. ${describeError(error)}`)
    }
  }

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: 'Home', to: '/s' },
          { label: 'Assessments', to: '/s/assessments' },
          { label: 'Before you start' },
        ]}
        title={assessment?.title ?? 'Before you start'}
        description="Finish these steps to begin. They take about two minutes."
      />
      <div className="max-w-3xl space-y-6">
        <Section title="Assessment" icon={ClipboardList} tone="teal">
          <dl className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <Detail
              label="Duration"
              value={assessment ? formatMinutes(assessment.durationMinutes) : '—'}
            />
            <Detail label="Closes" value={assessment ? formatDateTime(assessment.endsAt) : '—'} />
            <Detail label="Questions" value={assessment ? String(assessment.questionCount) : '—'} />
            <Detail label="Total marks" value={assessment ? String(assessment.totalMarks) : '—'} />
          </dl>
        </Section>

        <Section
          title="1. Rules"
          icon={ListChecks}
          tone="primary"
          description="Read these before you begin."
        >
          <ul className="list-disc space-y-1 py-4 pr-4 pl-9 text-base text-text">
            {[
              ...RULES,
              ...(monitored ? [MONITORED_RULE] : []),
              ...(strict ? [STRICT_RULE] : []),
            ].map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </Section>

        {monitored && (
          <>
            <Section
              title="2. Monitoring"
              icon={ShieldCheck}
              tone="teal"
              action={<Done done={consented} />}
            >
              <MonitoringDisclosure
                level={level}
                consented={consented}
                onConsentChange={setConsented}
              />
            </Section>

            {strict && (
              <CameraStep
                check={media}
                done={cameraDone}
                fallbackAllowed={fallbackAllowed}
                withoutCamera={withoutCamera}
                onContinueWithout={() => setWithoutCamera(true)}
              />
            )}

            <Section
              title={strict ? '4. Full screen' : '3. Full screen'}
              icon={Maximize}
              tone="primary"
              action={<Done done={fullscreen.active} />}
            >
              <FullscreenStep fullscreen={fullscreen} />
            </Section>
          </>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
          <Button disabled={!ready || starting} onClick={() => void begin()}>
            Start assessment
          </Button>
          <Link to="/s/assessments" className="text-base text-primary hover:underline">
            Back to assessments
          </Link>
          <p className="basis-full text-sm text-text-muted" aria-live="polite">
            {ready ? 'All steps are done.' : `To start, ${remaining.join(', ')}.`}
          </p>
        </div>
      </div>
    </>
  )
}
