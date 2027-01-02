import { Maximize } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { useFullscreen } from './useFullscreen'

/** The full-screen step of the start page. */
export function FullscreenStep({ fullscreen }: { fullscreen: ReturnType<typeof useFullscreen> }) {
  return (
    <div className="space-y-3 p-4">
      <p className="text-base text-text">
        The assessment runs in full screen. Leaving it shows a warning and is counted for review.
      </p>
      {fullscreen.active ? (
        <Button variant="secondary" size="sm" onClick={() => void fullscreen.exit()}>
          Leave full screen
        </Button>
      ) : (
        <Button
          variant="secondary"
          disabled={!fullscreen.supported}
          onClick={() => void fullscreen.enter()}
        >
          <Maximize /> Enter full screen
        </Button>
      )}
      {!fullscreen.supported && (
        <p role="alert" className="text-base text-danger">
          This browser does not support full screen. Use a current desktop browser.
        </p>
      )}
      {fullscreen.error && (
        <p role="alert" className="text-base text-danger">
          {fullscreen.error}
        </p>
      )}
    </div>
  )
}
