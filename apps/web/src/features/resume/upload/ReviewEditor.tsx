import { useRef } from 'react'
import { cn } from '@/lib/utils'
import { splitByMarks, type Mark } from './lowConfidence'

// The text box and the highlight layer behind it must lay text out identically.
const LAYOUT =
  'p-4 text-base leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] [scrollbar-gutter:stable]'

interface ReviewEditorProps {
  id: string
  value: string
  onChange: (value: string) => void
  marks: Mark[]
  disabled?: boolean
  invalid?: boolean
  describedBy?: string
  textareaRef: React.RefObject<HTMLTextAreaElement | null>
}

/**
 * An editable text box that shades the lines the OCR was unsure about. The shading sits in a layer
 * behind the box, which has the same text in the same place, so nothing about editing changes.
 */
export function ReviewEditor({
  id,
  value,
  onChange,
  marks,
  disabled,
  invalid,
  describedBy,
  textareaRef,
}: ReviewEditorProps) {
  const layer = useRef<HTMLDivElement>(null)
  const syncScroll = (event: React.UIEvent<HTMLTextAreaElement>) => {
    if (layer.current) layer.current.scrollTop = event.currentTarget.scrollTop
  }
  return (
    <div
      className={cn(
        'relative rounded-sm border bg-surface focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/40',
        invalid ? 'border-danger' : 'border-border',
      )}
    >
      <div
        ref={layer}
        aria-hidden="true"
        data-testid="review-highlights"
        className={cn(
          LAYOUT,
          'pointer-events-none absolute inset-0 overflow-y-auto text-transparent',
        )}
      >
        {splitByMarks(value, marks).map((piece, i) =>
          piece.mark ? (
            <mark key={i} className="rounded-sm bg-warning/25 text-transparent">
              {piece.text}
            </mark>
          ) : (
            <span key={i}>{piece.text}</span>
          ),
        )}
        {/* A trailing newline in the box shows as a line; keep the layer the same height. */}
        {'\n'}
      </div>
      <textarea
        id={id}
        ref={textareaRef}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onScroll={syncScroll}
        disabled={disabled}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        spellCheck={false}
        className={cn(
          LAYOUT,
          'relative block min-h-[420px] w-full resize-y overflow-y-auto bg-transparent text-text outline-none disabled:opacity-60',
        )}
      />
    </div>
  )
}
