import type { Mark } from './lowConfidence'

/** The uncertain lines still in the text, each with a button that selects it in the box. */
export function UncertainLines({
  marks,
  text,
  onShow,
}: {
  marks: Mark[]
  text: string
  onShow: (start: number, end: number) => void
}) {
  if (marks.length === 0) return null
  return (
    <section
      aria-label="Lines to check"
      className="mt-1 rounded-md border border-border bg-surface"
    >
      <h3 className="border-b border-border px-3 py-2 text-sm font-medium text-text">
        {marks.length === 1 ? '1 line to check' : `${marks.length} lines to check`}
      </h3>
      <ul className="divide-y divide-border">
        {marks.map((mark) => (
          <li key={`${mark.start}`} className="flex items-center gap-3 px-3 py-2">
            <p className="min-w-0 flex-1 truncate text-sm text-text">
              {text.slice(mark.start, mark.end)}
            </p>
            <span className="shrink-0 text-sm text-text-muted">
              {Math.round(mark.confidence)}% sure
            </span>
            <button
              type="button"
              onClick={() => onShow(mark.start, mark.end)}
              className="shrink-0 text-sm text-primary hover:underline"
            >
              Show in text
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
