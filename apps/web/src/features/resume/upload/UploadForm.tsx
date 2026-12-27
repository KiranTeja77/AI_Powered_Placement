import { Button } from '@/components/ui/button'
import { resumeApi } from '@/lib/api/resume-api'
import { FileDropzone } from './FileDropzone'
import { ReviewStep } from './ReviewStep'
import { UploadProgress } from './UploadProgress'
import { useFileUpload } from './useFileUpload'

/** Upload a file, wait while it is read, review the text, then analyze. */
export function UploadForm({ onPaste }: { onPaste: () => void }) {
  const upload = useFileUpload()
  const { stage, result } = upload

  if (stage === 'done' && result) {
    const discard = () => {
      // The file was kept when it was read; choosing another one removes it.
      void resumeApi.deleteFile(result.file.id).catch(() => undefined)
      upload.reset()
    }
    return <ReviewStep key={result.file.id} uploaded={result} onDiscard={discard} />
  }

  if (stage === 'uploading' || stage === 'reading') {
    return (
      <div className="space-y-3">
        <UploadProgress stage={stage} progress={upload.progress} fileName={upload.fileName} />
        <Button type="button" variant="secondary" size="sm" onClick={upload.reset}>
          Cancel
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <FileDropzone onFile={(file) => void upload.start(file)} error={upload.error} />
      <p className="text-sm text-text-muted">
        No file to hand?{' '}
        <button type="button" onClick={onPaste} className="text-primary hover:underline">
          Paste the text instead
        </button>
        .
      </p>
    </div>
  )
}
