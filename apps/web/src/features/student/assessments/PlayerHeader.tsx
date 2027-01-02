import { CloudCheck, CloudOff, Loader, Timer } from 'lucide-react'
import { formatClock } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { SaveState } from './useAutosave'

const SAVE_TEXT: Record<SaveState, { label: string; icon: typeof CloudCheck }> = {
  saved: { label: 'All answers saved', icon: CloudCheck },
  saving: { label: 'Saving', icon: Loader },
  error: { label: 'Not saved, trying again', icon: CloudOff },
}

interface PlayerHeaderProps {
  title: string
  saveState: SaveState
  position: number
  total: number
  secondsLeft: number
}

/** The sticky bar of the test: its title, whether answers are saved, where the student is and the time left. */
export function PlayerHeader({
  title,
  saveState,
  position,
  total,
  secondsLeft,
}: PlayerHeaderProps) {
  const { label, icon: SaveIcon } = SAVE_TEXT[saveState]
  const lowTime = secondsLeft <= 300
  return (
    <>
      <div className="sticky top-14 z-10 -mx-1 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-bg px-1 py-2">
        <h1 className="min-w-0 truncate text-lg font-semibold text-text">{title}</h1>
        <div className="flex flex-wrap items-center gap-3">
          <span
            className={cn(
              'flex items-center gap-1.5 text-sm',
              saveState === 'error' ? 'text-danger-text' : 'text-text-muted',
            )}
            role="status"
          >
            <SaveIcon className="size-4" aria-hidden="true" />
            {label}
          </span>
          <span className="text-sm text-text-muted">
            Question {position} of {total}
          </span>
          <span
            role="timer"
            aria-label={`Time left ${formatClock(secondsLeft)}`}
            className={cn(
              'flex items-center gap-1.5 rounded-sm border px-2 py-1 text-base font-medium tabular-nums',
              lowTime ? 'border-danger text-danger' : 'border-border text-text',
            )}
          >
            <Timer className="size-4" aria-hidden="true" />
            {formatClock(secondsLeft)}
          </span>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {secondsLeft === 300 ? 'Five minutes left.' : secondsLeft === 60 ? 'One minute left.' : ''}
      </p>
    </>
  )
}
