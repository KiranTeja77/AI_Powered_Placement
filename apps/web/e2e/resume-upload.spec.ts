import { expect, test } from '@playwright/test'
import { openPasteTab, registerViaApi, sampleResume, signIn } from './helpers.ts'

/**
 * A text PDF written by hand (one font, positioned lines), so no binary file is committed and the
 * analyzer reads it from its text layer. Long text is wrapped and spread over pages.
 */
function pdfFromText(text: string): Buffer {
  const lines = text.split('\n').flatMap((l) => l.match(/.{1,92}(\s|$)/g) ?? [''])
  const pages: string[][] = []
  for (let i = 0; i < lines.length; i += 48) pages.push(lines.slice(i, i + 48))
  const objects: string[] = []
  const add = (body: string) => objects.push(body) && objects.length
  const catalog = add('')
  const tree = add('')
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
  const kids = pages.map((page) => {
    const ops = ['BT', '/F1 10 Tf']
    page.forEach((line, i) => {
      const safe = line.replace(/[^\x20-\x7e]/g, ' ').replace(/([\\()])/g, '\\$1')
      ops.push(`1 0 0 1 50 ${790 - i * 15} Tm (${safe}) Tj`)
    })
    ops.push('ET')
    const stream = ops.join('\n')
    const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`)
    return add(
      `<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 595 842] /Contents ${content} 0 R ` +
        `/Resources << /Font << /F1 ${font} 0 R >> >> >>`,
    )
  })
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${tree} 0 R >>`
  objects[tree - 1] =
    `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`
  let out = '%PDF-1.4\n'
  const offsets = objects.map((body, i) => {
    const at = out.length
    out += `${i + 1} 0 obj\n${body}\nendobj\n`
    return at
  })
  const xref = out.length
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  out += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')
  out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(out, 'latin1')
}

test('a student uploads a PDF, reviews the text and analyzes it', async ({ page, request }) => {
  test.setTimeout(240_000)
  const student = await registerViaApi(request)
  await signIn(page, student.email)
  await page.goto('/s/resume')

  // Uploading is the main way in; the file is read before anything is analyzed.
  await expect(page.getByRole('tab', { name: 'Upload resume', selected: true })).toBeVisible()
  await page.getByLabel('Resume file').setInputFiles({
    name: 'my resume.pdf',
    mimeType: 'application/pdf',
    buffer: pdfFromText(sampleResume()),
  })

  // The review step shows the text that was read, and analysis waits for the student to confirm it.
  const box = page.getByLabel('Text read from your file')
  await expect(box).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText(/read from the text in the file/)).toBeVisible()
  await expect(box).toHaveValue(/Python/)
  await page.getByRole('button', { name: 'Analyze resume' }).click()
  await expect(page.getByText('Confirm that you checked the text')).toBeVisible()
  await expect(page).toHaveURL(/\/s\/resume$/)

  await page.getByLabel('I read the text and fixed what was wrong').click()
  await page.getByRole('button', { name: 'Analyze resume' }).click()
  await expect(page.getByRole('region', { name: 'Scores' })).toBeVisible({ timeout: 120_000 })

  // The report says which file it came from, and the original can be downloaded again.
  await expect(page.getByText(/Made from/)).toContainText('my resume.pdf')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download original' }).click()
  expect((await download).suggestedFilename()).toBe('my resume.pdf')
})

test('files that cannot be read are refused with a reason', async ({ page, request }) => {
  const student = await registerViaApi(request)
  await signIn(page, student.email)
  await page.goto('/s/resume')

  // A program renamed to .pdf: the type comes from the file's own bytes, not its name.
  await page.getByLabel('Resume file').setInputFiles({
    name: 'resume.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('MZ this is not a pdf, whatever the name says. '.repeat(10)),
  })
  await expect(page.getByRole('alert')).toContainText(
    'Upload a PDF, a Word (.docx) file or an image',
  )

  // The text tab is still there as the other way in.
  await openPasteTab(page)
  await expect(page.getByLabel('Resume text')).toBeVisible()
})
