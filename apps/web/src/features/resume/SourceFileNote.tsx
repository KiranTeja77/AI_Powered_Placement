import { Download, FileText } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { describeError } from '@/lib/api/errors'
import { resumeApi } from '@/lib/api/resume-api'
import type { SourceFile } from '@/lib/api/resume-types'
import { formatSize } from './upload/describe'

/** Says which uploaded file an analysis came from and lets the student download it again. */
export function SourceFileNote({ file }: { file: SourceFile }) {
  const [error, setError] = useState<string | null>(null)
  const download = async () => {
    setError(null)
    try {
      const { blob, filename } = await resumeApi.downloadFile(file.id)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename ?? file.name
      link.click()
      URL.revokeObjectURL(url)
    } catch (e) {
      setError(describeError(e))
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-surface px-3 py-2">
      <FileText className="size-4 shrink-0 text-text-muted" aria-hidden="true" />
      <p className="min-w-0 flex-1 text-sm text-text-muted">
        Made from <span className="font-medium text-text">{file.name}</span> (
        {formatSize(file.sizeBytes)}
        {file.ocrConfidence !== null && `, read with text recognition`})
      </p>
      <Button type="button" variant="secondary" size="sm" onClick={() => void download()}>
        <Download aria-hidden="true" />
        Download original
      </Button>
      {error && (
        <p role="alert" className="w-full text-sm text-danger-text">
          {error}
        </p>
      )}
    </div>
  )
}
