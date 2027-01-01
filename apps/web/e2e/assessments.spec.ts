import { expect, test } from '@playwright/test'
import { createQuestion, publishAssessment, registerAs, registerViaApi, signIn } from './helpers.ts'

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
