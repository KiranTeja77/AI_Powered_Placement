import { DriveDetailView } from '@/features/student/drives/DriveDetailView'
import { FullscreenWarning } from '@/features/student/assessments/MonitoringBanner'
import { ResultView } from '@/features/student/results/ResultView'
import { DevSection } from './DevSection'
import { SAMPLE_DRIVE, SAMPLE_RESULT } from './studentSamples'

function SampleNote() {
  return (
    <p className="rounded-md border border-border bg-surface-muted px-3 py-2 text-sm text-text">
      Sample data for layout only. It is not shown anywhere in the app.
    </p>
  )
}

/** Student screens that need content to show their layout. Everything here is labelled sample data. */
export function DevStudent() {
  return (
    <>
      <DevSection id="dev-fullscreen" title="Full-screen warning (sample)">
        <SampleNote />
        <FullscreenWarning onReturn={() => undefined} />
      </DevSection>

      <DevSection id="dev-result" title="Result page (sample)">
        <SampleNote />
        <div className="rounded-md border border-border p-3">
          <ResultView result={SAMPLE_RESULT} />
        </div>
      </DevSection>

      <DevSection id="dev-drive" title="Drive detail (sample)">
        <SampleNote />
        <div className="rounded-md border border-border p-3">
          <DriveDetailView drive={SAMPLE_DRIVE} />
        </div>
      </DevSection>
    </>
  )
}
