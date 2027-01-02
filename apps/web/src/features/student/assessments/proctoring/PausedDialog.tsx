import { Button } from '@/components/ui/button'

/**
 * Shown in the tab that lost the attempt: the test is open somewhere else, so this tab is paused. It cannot be
 * closed; the only way on is to use this tab instead.
 */
export function PausedDialog({ open, onTakeOver }: { open: boolean; onTakeOver: () => void }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-text/40 p-4">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="paused-title"
        aria-describedby="paused-text"
        className="grid max-w-md gap-3 rounded-md border border-border bg-surface p-5 shadow-popover"
      >
        <h2 id="paused-title" className="text-lg font-semibold text-text">
          This test is open in another tab
        </h2>
        <p id="paused-text" className="text-base text-text">
          It is paused here so your answers are saved from one place only. Carry on in the other
          tab, or use this tab instead. The other one is then paused, and the switch is noted for
          your teacher.
        </p>
        <div className="flex justify-end">
          <Button autoFocus onClick={onTakeOver}>
            Use this tab
          </Button>
        </div>
      </div>
    </div>
  )
}
