import { expect, test, type APIRequestContext, type Browser } from '@playwright/test'
import {
  publishAssessment,
  registerAs,
  registerViaApi,
  signIn,
  startTest,
  startUrl,
  type ProctoringChoice,
} from './helpers.ts'

// Needs the code runner, like coding.spec.ts; the `coding` CI job sets E2E_CODING=1.
test.skip(!process.env.E2E_CODING, 'needs the Piston code runner; set E2E_CODING=1')

// Right for most inputs but it drops negative even numbers, so the hidden tests catch it.
const PARTLY_RIGHT = `import sys
t = sys.stdin.read().split()
n = int(t[0])
print(sum(v for v in map(int, t[1:1 + n]) if v > 0 and v % 2 == 0))
`

const MARKS = 10

/** Faculty writes a coding question that points at a practice problem and publishes a test with it. */
async function publishCodingTest(
  browser: Browser,
  request: APIRequestContext,
  proctoring?: ProctoringChoice,
) {
  const id = Date.now().toString(36) + Math.floor(Math.random() * 100)
  const questionText = `E2E ${id}: sum the even numbers in a list`
  const title = `E2E coding test ${id}`
  const context = await browser.newContext()
  const faculty = await context.newPage()
  const staff = await registerAs(request, 'FACULTY')
  await signIn(faculty, staff.email, staff.home)
  await faculty.goto('/f/questions/new')
  await faculty.getByLabel('Question type').click()
  await faculty.getByRole('option', { name: 'Coding problem' }).click()
  await faculty.getByLabel('Problem statement').fill(questionText)
  await faculty.getByLabel('Practice problem').click()
  await faculty.getByRole('option', { name: 'Sum of the even numbers' }).click()
  await faculty.getByLabel('Explanation').fill('Keep the even numbers, including negative ones.')
  await faculty.getByLabel('Topic').fill('E2E coding')
  await faculty.getByLabel('Department').click()
  await faculty.getByRole('option', { name: 'All departments' }).click()
  await faculty.getByLabel('Marks').fill(String(MARKS))
  await faculty.getByRole('button', { name: 'Save question' }).click()
  await expect(faculty).toHaveURL(/\/f\/questions$/)
  await publishAssessment(faculty, title, questionText, String(MARKS), proctoring)
  await context.close()
  return { title, questionText }
}

/** Solves the question inside the test page with a program that passes some tests but not all. */
async function solvePartly(page: import('@playwright/test').Page) {
  const editor = page.locator('.monaco-editor').first()
  await editor.click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(PARTLY_RIGHT)
  await page.getByRole('button', { name: 'Submit', exact: true }).click()
  const summary = page.getByText(/\d+ of \d+\s+tests passed/).first()
  await expect(summary).toBeVisible({ timeout: 90_000 })
  const [, passedText, totalText] = /(\d+) of (\d+)\s+tests passed/.exec(
    (await summary.textContent()) ?? '',
  )!
  return { passed: Number(passedText), total: Number(totalText) }
}

async function submitTest(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: 'Submit assessment' }).click()
  await page
    .getByRole('dialog', { name: 'Submit this assessment' })
    .getByRole('button', { name: 'Submit assessment' })
    .click()
  await expect(page).toHaveURL(/\/s\/results\//)
}

test('a coding question in a test is marked in proportion to the tests the student passes', async ({
  browser,
  request,
}) => {
  test.setTimeout(300_000)
  const { title, questionText } = await publishCodingTest(browser, request)

  const studentContext = await browser.newContext()
  const student = await studentContext.newPage()
  await signIn(student, (await registerViaApi(request)).email)
  await student.goto('/s/assessments')
  const href = await student
    .getByRole('link', { name: new RegExp(`Start.*${title}`) })
    .first()
    .getAttribute('href')
  expect(href).toMatch(/\/s\/assessments\/[^/]+\/start$/)
  await student.goto(href!.replace(/\/start$/, '/take'))
  await expect(student.getByText(questionText)).toBeVisible()

  // The problem and the editor are in the test page itself.
  await expect(student.getByRole('heading', { name: 'Problem' })).toBeVisible()
  await expect(student.getByText('Sum of the even numbers').first()).toBeVisible()
  const { passed, total } = await solvePartly(student)
  expect(passed).toBeGreaterThan(0)
  expect(passed).toBeLessThan(total)

  // Submit the test and read the marks: the share of tests passed times the marks.
  await submitTest(student)
  const awarded = Math.round(((MARKS * passed) / total) * 100) / 100
  await expect(student.getByText(`${awarded} of ${MARKS} marks.`)).toBeVisible()
  await studentContext.close()
})

test('a proctored test with a coding question opens no new tab and logs no tab switch', async ({
  browser,
  request,
}) => {
  test.setTimeout(300_000)
  const { title, questionText } = await publishCodingTest(browser, request, {
    level: 'basic',
    warningLimit: '5',
  })

  const studentContext = await browser.newContext()
  const student = await studentContext.newPage()
  await signIn(student, (await registerViaApi(request)).email)
  await startTest(student, await startUrl(student, title), { camera: false })
  await student.getByRole('button', { name: 'Start assessment' }).click()
  await expect(student).toHaveURL(/\/take$/)
  await expect(student.getByText(questionText)).toBeVisible()
  await expect(student.getByRole('region', { name: 'Proctoring' })).toContainText(
    'Proctoring: Basic',
  )

  // Everything happens in this one page: read the problem, write code, run it, submit it.
  await expect(student.getByRole('heading', { name: 'Problem' })).toBeVisible()
  await expect(student.getByRole('link', { name: /new tab/i })).toHaveCount(0)
  const { total } = await solvePartly(student)
  expect(total).toBeGreaterThan(0)
  expect(student.context().pages()).toHaveLength(1)

  await submitTest(student)
  // Nothing was noted: no tab switch, no lost focus, no warning.
  await expect(student.getByText('Monitoring during this test')).toBeVisible()
  await expect(student.getByText('You switched to another tab or window.')).toHaveCount(0)
  await expect(student.getByText('The test window lost focus.')).toHaveCount(0)
  await expect(student.getByText('Warnings shown: 0 of 5.')).toBeVisible()
  await studentContext.close()
})
