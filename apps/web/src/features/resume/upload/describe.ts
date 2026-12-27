import type { Extraction } from '@/lib/api/resume-types'

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const pages = (n: number) => (n === 1 ? '1 page' : `${n} pages`)

/** One plain sentence on how the text was obtained, so the student knows how far to trust it. */
export function describeReading(extraction: Extraction): string {
  const count = pages(extraction.pageCount)
  const confidence =
    extraction.ocrConfidence === null ? '' : `, ${Math.round(extraction.ocrConfidence)}% sure`
  switch (extraction.method) {
    case 'text':
      return `${count}, read from the text in the file`
    case 'docx':
      return 'Word document, read from the text in the file'
    case 'ocr':
      return `${count}, read with text recognition${confidence}`
    case 'image':
      return `Photo, read with text recognition${confidence}`
    default:
      return `${count}, some pages read with text recognition${confidence}`
  }
}
