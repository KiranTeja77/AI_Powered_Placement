import { expect, test, type Page } from '@playwright/test'
import { registerAs, registerViaApi, signIn } from './helpers.ts'

/** A `datetime-local` value, `hours` from now, in the browser's own time zone. */
function localTime(hours: number): string {
  const d = new Date(Date.now() + hours * 3_600_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

async function createQuestion(page: Page, text: string) {
  await page.goto('/f/questions/new')
  await page.getByLabel('Question type').click()
  await page.getByRole('option', { name: 'Numeric answer' }).click()
  await page.getByLabel('Question', { exact: true }).fill(text)
  await page.getByLabel('Correct answer').fill('42')
  await page.getByLabel('Explanation').fill('Six multiplied by seven is forty-two.')
  await page.getByLabel('Topic').fill('E2E arithmetic')
  await page.getByLabel('Department').click()
  await page.getByRole('option', { name: 'All departments' }).click()
  await page.getByRole('button', { name: 'Save question' }).click()
  await expect(page).toHaveURL(/\/f\/questions$/)
}

async function publishAssessment(page: Page, title: string, questionText: string) {
  await page.goto('/f/assessments/new')
  await page.getByLabel('Title').fill(title)
  await page.getByLabel('Department').click()
  await page.getByRole('option', { name: 'All departments' }).click()
  await page.getByLabel('Window opens').fill(localTime(-1))
  await page.getByLabel('Window closes').fill(localTime(24))
  await page.getByLabel('Section 1 name').fill('Arithmetic')
  await page.getByRole('textbox', { name: 'Search questions' }).fill(questionText)
  await page.getByRole('checkbox', { name: new RegExp(questionText) }).click()
  await page.getByRole('button', { name: 'Add selected' }).click()
  await expect(page.getByLabel('Total marks')).toHaveValue('1')
  await page.getByRole('button', { name: 'Publish' }).click()
  await expect(page).toHaveURL(/\/f\/assessments$/)
}

test('faculty publishes a test, a student takes it, refreshes, submits and sees the result', async ({
  browser,
  request,
}) => {
  test.setTimeout(240_000)
  const id = Date.now().toString(36)
  const questionText = `E2E ${id}: what is 6 times 7?`
  const title = `E2E test ${id}`

  // Faculty writes a question and publishes a one-question test.
  const facultyContext = await browser.newContext()
  const faculty = await facultyContext.newPage()
  const staff = await registerAs(request, 'FACULTY')
  await signIn(faculty, staff.email, staff.home)
  await createQuestion(faculty, questionText)
  await faculty.getByRole('textbox', { name: 'Search questions' }).fill(questionText)
  await expect(faculty.getByText(questionText).first()).toBeVisible()
  await publishAssessment(faculty, title, questionText)
  await expect(faculty.getByText(title).first()).toBeVisible()
  await expect(faculty.getByText('Published').first()).toBeVisible()

  // The student finds it, starts it and answers.
  const studentContext = await browser.newContext()
  const student = await studentContext.newPage()
  await signIn(student, (await registerViaApi(request)).email)
  await student.goto('/s/assessments')
  await expect(student.getByText(title).first()).toBeVisible()
  const startLink = student.getByRole('link', { name: new RegExp(`Start.*${title}`) }).first()
  const href = await startLink.getAttribute('href')
  expect(href).toMatch(/\/s\/assessments\/[^/]+\/start$/)
  await student.goto(href!.replace(/\/start$/, '/take'))

  await expect(student.getByText(questionText)).toBeVisible()
  await expect(student.getByRole('timer')).toBeVisible()
  const saved = student.waitForResponse(
    (r) => r.request().method() === 'PUT' && /\/attempts\/[^/]+\/answers\//.test(r.url()),
  )
  await student.getByLabel('Your answer (a number)').fill('42')
  expect((await saved).status()).toBe(204)
  await expect(student.getByText('All answers saved')).toBeVisible()

  // A refresh brings the same attempt back with the answer still there.
  await student.reload()
  await expect(student.getByLabel('Your answer (a number)')).toHaveValue('42')
  await expect(student.getByText('Question 1 of 1')).toBeVisible()

  // Submit and read the result.
  await student.getByRole('button', { name: 'Submit assessment' }).click()
  await student
    .getByRole('dialog', { name: 'Submit this assessment' })
    .getByRole('button', { name: 'Submit assessment' })
    .click()
  await expect(student).toHaveURL(/\/s\/results\//)
  await expect(student.getByText('1 of 1', { exact: true })).toBeVisible()
  await expect(student.getByText('Correct', { exact: true })).toBeVisible()

  // It shows as completed, and the topic appears in progress.
  await student.goto('/s/assessments?tab=completed')
  await expect(student.getByText(title).first()).toBeVisible()
  await student.goto('/s/progress')
  await expect(student.getByText('E2E arithmetic').first()).toBeVisible()

  // Faculty sees the attempt.
  await faculty.goto('/f/assessments')
  await faculty.getByText(title).first().click()
  await expect(faculty.getByRole('heading', { name: title, level: 1 })).toBeVisible()
  await expect(faculty.getByText('1 of 1').first()).toBeVisible()

  await facultyContext.close()
  await studentContext.close()
})
