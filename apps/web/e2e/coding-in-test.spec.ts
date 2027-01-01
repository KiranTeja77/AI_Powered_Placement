import { expect, test } from '@playwright/test'
import { publishAssessment, registerAs, registerViaApi, signIn } from './helpers.ts'

// Needs the code runner, like coding.spec.ts; the `coding` CI job sets E2E_CODING=1.
test.skip(!process.env.E2E_CODING, 'needs the Piston code runner; set E2E_CODING=1')

// Right for most inputs but it drops negative even numbers, so the hidden tests catch it.
const PARTLY_RIGHT = `import sys
t = sys.stdin.read().split()
n = int(t[0])
print(sum(v for v in map(int, t[1:1 + n]) if v > 0 and v % 2 == 0))
`

const MARKS = 10

test('a coding question in a test is marked in proportion to the tests the student passes', async ({
  browser,
  request,
}) => {
  test.setTimeout(300_000)
  const id = Date.now().toString(36)
  const questionText = `E2E ${id}: sum the even numbers in a list`
  const title = `E2E coding test ${id}`

  // Faculty writes a coding question that points at a practice problem, then publishes a test.
  const facultyContext = await browser.newContext()
  const faculty = await facultyContext.newPage()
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
  await publishAssessment(faculty, title, questionText, String(MARKS))

  // The student starts the test; the question names the problem and links to it.
  const studentContext = await browser.newContext()
  const student = await studentContext.newPage()
  await signIn(student, (await registerViaApi(request)).email)
  await student.goto('/s/assessments')
  const startLink = student.getByRole('link', { name: new RegExp(`Start.*${title}`) }).first()
  const href = await startLink.getAttribute('href')
  expect(href).toMatch(/\/s\/assessments\/[^/]+\/start$/)
  const takeUrl = href!.replace(/\/start$/, '/take')
  await student.goto(takeUrl)
  await expect(student.getByText(questionText)).toBeVisible()
  await expect(student.getByText('Sum of the even numbers').first()).toBeVisible()
  const problemHref = await student
    .getByRole('link', { name: 'Open the problem in a new tab' })
    .getAttribute('href')
  expect(problemHref).toMatch(/^\/s\/practice\/coding\//)

  // Solve it with a program that passes some tests but not all.
  await student.goto(problemHref!)
  const editor = student.locator('.monaco-editor').first()
  await editor.click()
  await student.keyboard.press('Control+A')
  await student.keyboard.insertText(PARTLY_RIGHT)
  await student.getByRole('button', { name: 'Submit', exact: true }).click()
  const summary = student.getByText(/\d+ of \d+\s+tests passed/).first()
  await expect(summary).toBeVisible({ timeout: 90_000 })
  const [, passedText, totalText] = /(\d+) of (\d+)\s+tests passed/.exec(
    (await summary.textContent()) ?? '',
  )!
  const passed = Number(passedText)
  const total = Number(totalText)
  expect(passed).toBeGreaterThan(0)
  expect(passed).toBeLessThan(total)

  // Back in the test, submit it and read the marks: the share of tests passed times the marks.
  await student.goto(takeUrl)
  await student.getByRole('button', { name: 'Submit assessment' }).click()
  await student
    .getByRole('dialog', { name: 'Submit this assessment' })
    .getByRole('button', { name: 'Submit assessment' })
    .click()
  await expect(student).toHaveURL(/\/s\/results\//)
  const awarded = Math.round(((MARKS * passed) / total) * 100) / 100
  await expect(student.getByText(`${awarded} of ${MARKS} marks.`)).toBeVisible()

  await facultyContext.close()
  await studentContext.close()
})
