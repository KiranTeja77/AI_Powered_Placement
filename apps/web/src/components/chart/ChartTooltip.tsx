import type { ReactNode } from 'react'

interface TooltipRow {
  name?: string | number
  value?: string | number | readonly (string | number)[]
  color?: string
}

/** White card, border, small shadow, one line per series: a dot, the label and the value. */
export function ChartTooltip({
  active,
  payload,
  title,
}: {
  active?: boolean
  payload?: readonly TooltipRow[]
  title?: ReactNode
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-md border border-border bg-surface px-3 py-2 text-sm text-text shadow-popover">
      {title && <p className="mb-1 font-medium">{title}</p>}
      <ul className="space-y-0.5">
        {payload.map((row, i) => (
          <li key={`${String(row.name)}-${i}`} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full"
              style={{ background: row.color }}
            />
            <span className="text-text-muted">{row.name}</span>
            <span className="ml-auto pl-3 font-medium tabular-nums">{String(row.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
