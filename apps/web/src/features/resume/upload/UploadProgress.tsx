import { Check, Loader2 } from 'lucide-react'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'
import type { UploadStage } from './useFileUpload'

/** The two real stages of an upload: the bytes going up, then the analyzer reading them. */
export function UploadProgress({
  stage,
  progress,
  fileName,
}: {
  stage: UploadStage
  progress: number
  fileName: string | null
}) {
  const uploading = stage === 'uploading'
  const percent = Math.round(progress * 100)
  const rows = [
    {
      label: uploading ? `Uploading ${percent}%` : 'Uploaded',
      done: !uploading,
      current: uploading,
    },
    {
      label: 'Reading the text',
      done: stage === 'done',
      current: stage === 'reading',
    },
  ]
  return (
    <div
      role="status"
      aria-label="Upload progress"
      className="space-y-3 rounded-md border border-border bg-surface p-4"
    >
      {fileName && <p className="truncate text-base font-medium text-text">{fileName}</p>}
      <ol className="space-y-1.5">
        {rows.map((row) => (
          <li
            key={row.label}
            aria-current={row.current ? 'step' : undefined}
            className={cn(
              'flex items-center gap-2 text-base',
              row.current ? 'font-medium text-text' : 'text-text-muted',
            )}
          >
            {row.done ? (
              <Check className="size-4 text-success-text" aria-hidden="true" />
            ) : row.current ? (
              <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" />
            ) : (
              <span className="size-4 rounded-full border border-border" aria-hidden="true" />
            )}
            {row.label}
          </li>
        ))}
      </ol>
      {uploading && <Progress value={percent} aria-label="Upload percentage" />}
      {stage === 'reading' && (
        <p className="text-sm text-text-muted">
          Scanned files and photos are read with text recognition. This can take up to a minute.
        </p>
      )}
    </div>
  )
}
