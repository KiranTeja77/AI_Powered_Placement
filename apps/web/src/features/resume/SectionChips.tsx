import { Check, Minus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { detectSections, SECTION_LABEL, type SectionId } from './sections'

const ORDER: SectionId[] = [
  'summary',
  'education',
  'skills',
  'projects',
  'experience',
  'certifications',
]

/** Small chips showing which sections the text seems to have, updated as the student types. */
export function SectionChips({ text }: { text: string }) {
  const found = detectSections(text)
  return (
    <ul aria-label="Sections found in your text" className="flex flex-wrap gap-1.5">
      {ORDER.map((id) => {
        const has = found.has(id)
        return (
          <li
            key={id}
            className={cn(
              'inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-sm',
              has
                ? 'border-success/30 bg-success/10 text-success-text'
                : 'border-border bg-surface text-text-muted',
            )}
          >
            {has ? (
              <Check className="size-3.5" aria-hidden="true" />
            ) : (
              <Minus className="size-3.5" aria-hidden="true" />
            )}
            {SECTION_LABEL[id]}
            <span className="sr-only">{has ? ' found' : ' not found'}</span>
          </li>
        )
      })}
    </ul>
  )
}
