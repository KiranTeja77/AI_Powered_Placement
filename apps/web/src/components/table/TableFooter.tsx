import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface TableFooterProps {
  /** Zero-based. */
  page: number
  pageSize: number
  total: number
  onPrevious: () => void
  onNext: () => void
}

/** "Showing 1-20 of 134" on the left, page controls on the right, inside the table card. */
export function TableFooter({ page, pageSize, total, onPrevious, onNext }: TableFooterProps) {
  const from = total === 0 ? 0 : page * pageSize + 1
  const to = Math.min(total, (page + 1) * pageSize)
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  return (
    <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-2.5">
      <p className="text-sm text-text-muted tabular-nums">
        Showing {from}–{to} of {total}
      </p>
      <div className="flex items-center gap-2">
        <span className="text-sm text-text-muted tabular-nums">
          Page {page + 1} of {pageCount}
        </span>
        <Button
          variant="secondary"
          size="icon"
          aria-label="Previous page"
          disabled={page <= 0}
          onClick={onPrevious}
        >
          <ChevronLeft />
        </Button>
        <Button
          variant="secondary"
          size="icon"
          aria-label="Next page"
          disabled={page >= pageCount - 1}
          onClick={onNext}
        >
          <ChevronRight />
        </Button>
      </div>
    </div>
  )
}
