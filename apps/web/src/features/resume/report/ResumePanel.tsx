import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import type { ResumeSkill } from '@/lib/api/resume-types'
import { cn } from '@/lib/utils'
import { ResumeViewer, type Focus } from './ResumeViewer'

const LEGEND = [
  { label: 'Applied', swatch: 'bg-success' },
  { label: 'Listed only', swatch: 'bg-warning' },
  { label: 'Possible', swatch: 'border border-dashed border-text-muted' },
]

/** The resume beside the findings. On a phone it folds away; asking to see a place opens it. */
export function ResumePanel({
  text,
  skills,
  removed,
  focus,
  open,
  onToggle,
}: {
  text: string
  skills: ResumeSkill[]
  removed: ReadonlySet<string>
  focus: Focus | null
  open: boolean
  onToggle: () => void
}) {
  const [id] = useState(() => `resume-panel-${Math.random().toString(36).slice(2, 8)}`)
  return (
    <section
      aria-label="Your resume"
      className="rounded-md border border-border bg-surface lg:sticky lg:top-4 lg:self-start"
    >
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
        <h2 className="text-base font-semibold text-text">Your resume</h2>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={id}
          className="flex items-center gap-1 text-sm text-primary lg:hidden"
        >
          {open ? 'Hide' : 'Show'}
          <ChevronDown
            className={cn('size-4 transition-transform duration-150', open && 'rotate-180')}
            aria-hidden="true"
          />
        </button>
        <ul className="hidden items-center gap-3 text-sm text-text-muted lg:flex">
          {LEGEND.map((l) => (
            <li key={l.label} className="flex items-center gap-1.5">
              <span aria-hidden className={cn('h-0.5 w-3', l.swatch)} />
              {l.label}
            </li>
          ))}
        </ul>
      </div>
      <div
        id={id}
        role="region"
        aria-label="Resume text"
        tabIndex={0}
        className={cn(
          'max-h-[70vh] overflow-y-auto p-4 lg:block lg:max-h-[calc(100vh-9rem)]',
          open ? 'block' : 'hidden',
        )}
      >
        <ResumeViewer text={text} skills={skills} removed={removed} focus={focus} />
      </div>
    </section>
  )
}
