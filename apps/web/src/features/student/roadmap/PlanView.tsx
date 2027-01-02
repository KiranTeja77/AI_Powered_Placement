import { CircleCheckBig, Clock, Flag, RefreshCw, Settings2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { StatCard } from '@/components/StatCard'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { describeError } from '@/lib/api/errors'
import { useReplan, useTickTask } from '@/lib/api/roadmap-queries'
import type { Roadmap, RoadmapTask } from '@/lib/api/roadmap-types'
import { formatDate, formatMinutes } from '@/lib/format'
import { NotesCard } from './NotesCard'
import { SetupForm } from './SetupForm'
import { WeekSection } from './WeekSection'

/** A configured roadmap: progress, the notices that matter, and the weeks. */
export function PlanView({ roadmap, showNotes }: { roadmap: Roadmap; showNotes: boolean }) {
  const [editing, setEditing] = useState(false)
  const replan = useReplan()
  const tick = useTickTask()
  const settings = roadmap.settings
  if (!settings) return null

  const current = roadmap.weeks.find((w) => w.current)
  const tips = new Map((roadmap.notes?.weekTips ?? []).map((t) => [t.week, t.tip]))

  const onToggle = (task: RoadmapTask, done: boolean) =>
    tick.mutate({ id: task.id, done }, { onError: (e) => toast.error(describeError(e)) })
  const onReplan = () =>
    replan.mutate(undefined, {
      onSuccess: () => toast.success('The plan was updated'),
      onError: (e) => toast.error(describeError(e)),
    })

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Tasks done"
          icon={CircleCheckBig}
          tone="success"
          value={`${roadmap.doneCount} of ${roadmap.taskCount}`}
          hint="Across the whole plan"
        />
        <StatCard
          label="This week"
          icon={Clock}
          tone="teal"
          value={current ? `${current.doneCount} of ${current.taskCount}` : '\u2014'}
          hint={current ? `${formatMinutes(current.plannedMinutes)} planned` : 'Outside the plan'}
        />
        <StatCard
          label="Target date"
          icon={Flag}
          tone="violet"
          value={settings.targetDate ? formatDate(settings.targetDate) : '\u2014'}
          hint={`${settings.weeklyHours} hours a week, ${settings.totalWeeks} weeks`}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-text-muted">
          Tasks are ticked for you when your activity shows they are done. Tick the rest yourself.
        </p>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
            <Settings2 aria-hidden /> Change hours or date
          </Button>
          <Button variant="secondary" size="sm" onClick={onReplan} disabled={replan.isPending}>
            <RefreshCw aria-hidden /> {replan.isPending ? 'Re-planning' : 'Re-plan'}
          </Button>
        </div>
      </div>

      {roadmap.outdated && (
        <p
          role="status"
          className="rounded-md border border-border bg-primary-subtle px-4 py-3 text-sm text-text"
        >
          You have a newer resume analysis than the one this plan was made from. Re-plan to use it.
          Tasks you finished are kept.
        </p>
      )}
      {roadmap.unscheduled > 0 && (
        <p
          role="status"
          className="rounded-md border border-border bg-warning-subtle px-4 py-3 text-sm text-warning-text"
        >
          {roadmap.unscheduled} {roadmap.unscheduled === 1 ? 'task does' : 'tasks do'} not fit
          before your target date at {settings.weeklyHours} hours a week. Add hours or move the
          date.
        </p>
      )}

      {showNotes && roadmap.notesAvailable && <NotesCard roadmap={roadmap} />}

      {roadmap.weeks.map((week) => (
        <WeekSection
          key={week.week}
          week={week}
          tip={tips.get(week.week)}
          busy={tick.isPending}
          onToggle={onToggle}
        />
      ))}

      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change your plan settings</DialogTitle>
            <DialogDescription>
              The plan is built again from your current data. Finished tasks stay finished.
            </DialogDescription>
          </DialogHeader>
          <SetupForm current={settings} onDone={() => setEditing(false)} />
        </DialogContent>
      </Dialog>
    </div>
  )
}
