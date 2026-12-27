import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import { resumeApi } from '@/lib/api/resume-api'
import type { Extraction, UploadedFile } from '@/lib/api/resume-types'
import { ResumeForm } from '../ResumeForm'
import { SourceFileNote } from '../SourceFileNote'
import { describeReading } from '../upload/describe'
import { findMarks, splitByMarks } from '../upload/lowConfidence'
import { checkFile } from '../upload/useFileUpload'
import { makeDetail, renderWithProviders, ROLES } from './support'

vi.mock('@/lib/api/resume-api', () => ({
  resumeApi: {
    roles: vi.fn(),
    analyze: vi.fn(),
    careerInterests: vi.fn(),
    uploadFile: vi.fn(),
    deleteFile: vi.fn(),
    downloadFile: vi.fn(),
  },
}))

const api = vi.mocked(resumeApi)

const TEXT =
  'Asha Verma\nasha@example.com\nSKILLS\nPython, SQL, Docker\nPR0JECTS\nCampus Portal built with Node.js\n'.repeat(
    3,
  )
const UNSURE = 'PR0JECTS'

function extraction(overrides: Partial<Extraction> = {}): Extraction {
  return {
    text: TEXT,
    fileType: 'pdf',
    method: 'ocr',
    pageCount: 1,
    ocrConfidence: 72.4,
    pages: [{ page: 1, method: 'ocr', characters: TEXT.length, confidence: 72.4, note: null }],
    lowConfidenceLines: [{ page: 1, text: UNSURE, confidence: 41 }],
    ...overrides,
  }
}

function uploaded(overrides: Partial<Extraction> = {}): UploadedFile {
  return {
    file: {
      id: 'file-1',
      name: 'resume.pdf',
      contentType: 'application/pdf',
      sizeBytes: 250_000,
      method: 'ocr',
      pageCount: 1,
      ocrConfidence: 72.4,
      createdAt: '2026-12-27T08:00:00Z',
    },
    extraction: extraction(overrides),
  }
}

const pdf = () => new File(['%PDF-1.4'], 'resume.pdf', { type: 'application/pdf' })

beforeEach(() => {
  vi.resetAllMocks()
  api.roles.mockResolvedValue(ROLES)
  api.careerInterests.mockResolvedValue({ roleSlugs: [] })
  api.deleteFile.mockResolvedValue(undefined)
})

async function choose(file = pdf()) {
  // The browser's own file picker filters by type; a dropped or renamed file is not filtered.
  await userEvent.setup({ applyAccept: false }).upload(screen.getByLabelText('Resume file'), file)
}

describe('adding a resume', () => {
  it('offers uploading first and pasting as the other tab', async () => {
    renderWithProviders(<ResumeForm />)
    expect(screen.getByRole('tab', { name: 'Upload resume' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    expect(screen.getByRole('button', { name: 'Choose a file' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('tab', { name: 'Paste text' }))
    expect(screen.getByLabelText('Resume text')).toBeInTheDocument()
  })

  it('moves to the paste tab from the link under the upload box', async () => {
    renderWithProviders(<ResumeForm />)
    await userEvent.click(screen.getByRole('button', { name: 'Paste the text instead' }))
    expect(screen.getByLabelText('Resume text')).toBeInTheDocument()
  })
})

describe('checkFile', () => {
  it('refuses an empty, oversized or unsupported file before sending it', () => {
    expect(checkFile(new File([], 'a.pdf'))).toBe('This file is empty.')
    const big = new File(['x'], 'a.pdf')
    Object.defineProperty(big, 'size', { value: 5 * 1024 * 1024 + 1 })
    expect(checkFile(big)).toBe('This file is larger than 5 MB.')
    expect(checkFile(new File(['x'], 'notes.txt'))).toMatch(/Choose a PDF/)
    expect(checkFile(new File(['x'], 'Resume.PDF'))).toBeNull()
    expect(checkFile(new File(['x'], 'photo.jpeg'))).toBeNull()
  })

  it('shows the reason on screen and sends nothing', async () => {
    renderWithProviders(<ResumeForm />)
    await choose(new File(['x'], 'macro.exe'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose a PDF')
    expect(api.uploadFile).not.toHaveBeenCalled()
  })
})

describe('the upload', () => {
  it('shows the two real stages and then the review step', async () => {
    let finish: (value: UploadedFile) => void = () => undefined
    api.uploadFile.mockImplementation((_file, options) => {
      options?.onProgress?.(0.4)
      return new Promise<UploadedFile>((resolve) => {
        finish = resolve
      })
    })
    renderWithProviders(<ResumeForm />)
    await choose()

    const status = await screen.findByRole('status', { name: 'Upload progress' })
    expect(within(status).getByText('Uploading 40%')).toBeInTheDocument()
    expect(within(status).getByText('resume.pdf')).toBeInTheDocument()

    // the file has been sent: now it is being read
    api.uploadFile.mock.calls[0]![1]!.onSent?.()
    expect(await within(status).findByText('Reading the text')).toHaveAttribute(
      'aria-current',
      'step',
    )
    expect(within(status).getByText('Uploaded')).toBeInTheDocument()

    finish(uploaded())
    expect(await screen.findByLabelText('Text read from your file')).toBeInTheDocument()
  })

  it('explains a refused file and lets the student try again', async () => {
    api.uploadFile.mockRejectedValue(
      new ApiError({
        status: 422,
        code: 'encrypted_pdf',
        message: 'This PDF is password protected. Save an unprotected copy and upload that.',
      }),
    )
    renderWithProviders(<ResumeForm />)
    await choose()
    expect(await screen.findByRole('alert')).toHaveTextContent('password protected')
    expect(screen.getByRole('button', { name: 'Choose a file' })).toBeInTheDocument()
  })

  it('says so when reading files is unavailable', async () => {
    api.uploadFile.mockRejectedValue(
      new ApiError({ status: 503, code: 'extraction_unavailable', message: 'down' }),
    )
    renderWithProviders(<ResumeForm />)
    await choose()
    expect(await screen.findByRole('alert')).toHaveTextContent(/Paste the text instead/)
  })
})

describe('the review step', () => {
  async function toReview(overrides: Partial<Extraction> = {}) {
    api.uploadFile.mockResolvedValue(uploaded(overrides))
    renderWithProviders(<ResumeForm />)
    await choose()
    return screen.findByLabelText('Text read from your file')
  }

  it('shows the text to edit, how it was read, and the uncertain lines', async () => {
    const box = await toReview()
    expect(box).toHaveValue(TEXT)
    expect(screen.getByText(/1 page, read with text recognition, 72% sure/)).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Lines to check' })).toHaveTextContent(
      '1 line to check',
    )
    // the uncertain text is shaded in the layer behind the box
    const layer = screen.getByTestId('review-highlights')
    expect(layer.querySelectorAll('mark')).toHaveLength(1)
    expect(layer.querySelector('mark')).toHaveTextContent(UNSURE)
  })

  it('stops marking a line once the student has fixed it', async () => {
    const box = await toReview()
    await userEvent.clear(box)
    await userEvent.click(box)
    await userEvent.paste(TEXT.replaceAll(UNSURE, 'PROJECTS'))
    expect(screen.queryByRole('region', { name: 'Lines to check' })).not.toBeInTheDocument()
    expect(screen.getByTestId('review-highlights').querySelectorAll('mark')).toHaveLength(0)
  })

  it('selects an uncertain line in the box', async () => {
    const box = (await toReview()) as HTMLTextAreaElement
    await userEvent.click(screen.getAllByRole('button', { name: 'Show in text' })[0]!)
    expect(box.value.slice(box.selectionStart, box.selectionEnd)).toBe(UNSURE)
  })

  it('will not analyze until the student confirms they checked the text', async () => {
    await toReview()
    await userEvent.click(screen.getByRole('button', { name: 'Analyze resume' }))
    expect(await screen.findByText('Confirm that you checked the text')).toBeInTheDocument()
    expect(api.analyze).not.toHaveBeenCalled()
  })

  it('analyzes the edited text and names the file it came from', async () => {
    api.analyze.mockResolvedValue(makeDetail())
    const box = await toReview()
    await userEvent.type(box, 'Extra line added by the student')
    await userEvent.click(screen.getByLabelText('I read the text and fixed what was wrong'))
    await userEvent.click(screen.getByRole('button', { name: 'Analyze resume' }))

    await waitFor(() => expect(api.analyze).toHaveBeenCalledTimes(1))
    const sent = api.analyze.mock.calls[0]![0]
    expect(sent.fileId).toBe('file-1')
    expect(sent.text).toBe(TEXT + 'Extra line added by the student')
    expect(sent.targetRoles).toEqual([])
  })

  it('removes the stored file when the student chooses another', async () => {
    await toReview()
    await userEvent.click(screen.getByRole('button', { name: 'Choose another file' }))
    expect(api.deleteFile).toHaveBeenCalledWith('file-1')
    expect(await screen.findByRole('button', { name: 'Choose a file' })).toBeInTheDocument()
  })

  it('shows no uncertain lines for a file read from its own text', async () => {
    await toReview({ method: 'text', ocrConfidence: null, lowConfidenceLines: [] })
    expect(screen.getByText(/1 page, read from the text in the file/)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Lines to check' })).not.toBeInTheDocument()
  })
})

describe('low-confidence marks', () => {
  const lines = [
    { page: 1, text: 'beta', confidence: 40 },
    { page: 1, text: 'gamma', confidence: 55 },
    { page: 1, text: 'missing', confidence: 30 },
  ]

  it('finds each line after the previous one and skips lines that are gone', () => {
    const marks = findMarks('alpha\nbeta\ngamma\n', lines)
    expect(marks.map((m) => [m.start, m.end])).toEqual([
      [6, 10],
      [11, 16],
    ])
  })

  it('cuts the text into pieces without losing a character', () => {
    const text = 'alpha\nbeta\ngamma\ntail'
    const pieces = splitByMarks(text, findMarks(text, lines))
    expect(pieces.map((p) => p.text).join('')).toBe(text)
    expect(pieces.filter((p) => p.mark).map((p) => p.text)).toEqual(['beta', 'gamma'])
  })

  it('does not search backwards for a line that came earlier in the file', () => {
    expect(findMarks('gamma\nbeta', lines).map((m) => m.start)).toEqual([6])
  })
})

describe('describeReading', () => {
  it('says how the text was obtained', () => {
    expect(describeReading(extraction({ method: 'docx', pageCount: 1, ocrConfidence: null }))).toBe(
      'Word document, read from the text in the file',
    )
    expect(describeReading(extraction({ method: 'image', ocrConfidence: 63.4 }))).toBe(
      'Photo, read with text recognition, 63% sure',
    )
    expect(describeReading(extraction({ method: 'mixed', pageCount: 3 }))).toBe(
      '3 pages, some pages read with text recognition, 72% sure',
    )
  })
})

describe('SourceFileNote', () => {
  it('downloads the original file again', async () => {
    const created = vi.fn(() => 'blob:x')
    const revoked = vi.fn()
    Object.assign(URL, { createObjectURL: created, revokeObjectURL: revoked })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    api.downloadFile.mockResolvedValue({ blob: new Blob(['x']), filename: 'resume.pdf' })

    renderWithProviders(<SourceFileNote file={uploaded().file} />)
    expect(screen.getByText(/Made from/)).toHaveTextContent('resume.pdf')
    await userEvent.click(screen.getByRole('button', { name: 'Download original' }))

    await waitFor(() => expect(click).toHaveBeenCalled())
    expect(api.downloadFile).toHaveBeenCalledWith('file-1')
    expect(revoked).toHaveBeenCalledWith('blob:x')
    click.mockRestore()
  })

  it('tells the student when the download fails', async () => {
    api.downloadFile.mockRejectedValue(new ApiError({ status: 404, message: 'File not found' }))
    renderWithProviders(<SourceFileNote file={uploaded().file} />)
    await userEvent.click(screen.getByRole('button', { name: 'Download original' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('File not found')
  })
})
