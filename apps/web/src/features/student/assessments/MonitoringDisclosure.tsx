import { useId } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import type { ProctoringLevel } from '@/lib/api/assessment-types'
import { checkedAt, storedAt } from './proctoring/events'

interface MonitoringDisclosureProps {
  level: ProctoringLevel
  consented: boolean
  onConsentChange: (value: boolean) => void
}

/** What is checked at this level, what is stored, and the consent the student must give to continue. */
export function MonitoringDisclosure({
  level,
  consented,
  onConsentChange,
}: MonitoringDisclosureProps) {
  const id = useId()
  return (
    <div className="space-y-3 p-4">
      <div>
        <h3 className="text-base font-medium text-text">What is checked</h3>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-base text-text">
          {checkedAt(level).map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
      <div>
        <h3 className="text-base font-medium text-text">What is stored</h3>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-base text-text">
          {storedAt(level).map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
      <div>
        <h3 className="text-base font-medium text-text">What it is used for</h3>
        <p className="mt-1 text-base text-text">
          Each event is shown to you as a warning and to your teacher in a report. An alert is a
          signal for review, not proof that anything went wrong. A person makes any decision.
        </p>
      </div>
      <div className="flex items-start gap-2 border-t border-border pt-3">
        <Checkbox
          id={id}
          checked={consented}
          onCheckedChange={(v) => onConsentChange(v === true)}
          className="mt-0.5"
        />
        <Label htmlFor={id} className="font-normal">
          I have read what is checked and stored, and I agree to be monitored during this
          assessment.
        </Label>
      </div>
    </div>
  )
}
