import { useCallback, useRef, useState } from 'react'
import { ApiError, describeError } from '@/lib/api/errors'
import { resumeApi } from '@/lib/api/resume-api'
import { MAX_UPLOAD_BYTES, type UploadedFile } from '@/lib/api/resume-types'

export type UploadStage = 'idle' | 'uploading' | 'reading' | 'done' | 'failed'

const EXTENSIONS = /\.(pdf|docx|png|jpe?g|webp)$/i

/** What is wrong with a file before it is sent, or null. The server checks the real type again. */
export function checkFile(file: File): string | null {
  if (file.size === 0) return 'This file is empty.'
  if (file.size > MAX_UPLOAD_BYTES) return 'This file is larger than 5 MB.'
  if (!EXTENSIONS.test(file.name)) return 'Choose a PDF, a Word (.docx) file or an image.'
  return null
}

/**
 * Sends one file and reports the two real stages: the bytes going up (with a percentage), then the
 * analyzer reading them. Nothing here moves on a timer.
 */
export function useFileUpload() {
  const [stage, setStage] = useState<UploadStage>('idle')
  const [progress, setProgress] = useState(0)
  const [result, setResult] = useState<UploadedFile | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const controller = useRef<AbortController | null>(null)

  const start = useCallback(async (file: File) => {
    const problem = checkFile(file)
    setFileName(file.name)
    setResult(null)
    if (problem) {
      setError(problem)
      setStage('failed')
      return
    }
    controller.current?.abort()
    const abort = new AbortController()
    controller.current = abort
    setError(null)
    setProgress(0)
    setStage('uploading')
    try {
      const uploaded = await resumeApi.uploadFile(file, {
        signal: abort.signal,
        onProgress: setProgress,
        onSent: () => setStage('reading'),
      })
      setResult(uploaded)
      setStage('done')
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
      setError(
        e instanceof ApiError && e.status === 503
          ? 'Reading files is temporarily unavailable. Paste the text instead, or try again in a moment.'
          : describeError(e),
      )
      setStage('failed')
    }
  }, [])

  const reset = useCallback(() => {
    controller.current?.abort()
    setStage('idle')
    setProgress(0)
    setResult(null)
    setError(null)
    setFileName(null)
  }, [])

  return { stage, progress, result, error, fileName, start, reset }
}
