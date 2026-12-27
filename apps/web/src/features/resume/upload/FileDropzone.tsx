import { FileUp } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { UPLOAD_ACCEPT } from '@/lib/api/resume-types'
import { cn } from '@/lib/utils'

/** Choose a file or drop one here. The only control is a button, so the keyboard reaches it. */
export function FileDropzone({
  onFile,
  error,
}: {
  onFile: (file: File) => void
  error: string | null
}) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  return (
    <div className="space-y-2">
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          const file = e.dataTransfer.files[0]
          if (file) onFile(file)
        }}
        className={cn(
          'flex flex-col items-center gap-3 rounded-md border border-dashed px-4 py-10 text-center',
          over ? 'border-primary bg-primary-subtle' : 'border-border bg-surface',
        )}
      >
        <span className="flex size-10 items-center justify-center rounded-full bg-primary-subtle text-primary">
          <FileUp className="size-5" aria-hidden="true" />
        </span>
        <div>
          <p className="text-base font-medium text-text">Upload your resume</p>
          <p className="mt-1 text-sm text-text-muted">
            PDF, Word (.docx), PNG, JPG or WEBP. Up to 5 MB and 4 pages.
          </p>
        </div>
        <Button type="button" onClick={() => input.current?.click()}>
          Choose a file
        </Button>
        <input
          ref={input}
          type="file"
          accept={UPLOAD_ACCEPT}
          aria-label="Resume file"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) onFile(file)
          }}
        />
        <p className="max-w-md text-sm text-text-muted">
          Scanned files and photos are read with text recognition, which can make mistakes. You will
          check the text before it is analyzed.
        </p>
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      )}
    </div>
  )
}
