import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'
import {
  chooseRole,
  openPasteTab,
  PASSWORD,
  registerViaApi,
  sampleResume,
  signIn,
} from './helpers.ts'

// Solving a problem needs the code runner, like coding.spec.ts; the `coding` CI job sets E2E_CODING=1.
test.skip(!process.env.E2E_CODING, 'needs the Piston code runner; set E2E_CODING=1')

/**
 * The reference solutions in tools/coding-problems are whole Python programs that read the input and
 * print the answer, and the CI job already proves each passes every test. The plan picks the
 * practice problem, so the spec looks its solution up by title instead of assuming which one it is.
 */
function referenceSolution(title: string): string {
  const dir = fileURLToPath(new URL('../../../tools/coding-problems/problems/', import.meta.url))
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.py'))) {
    const source = readFileSync(`${dir}${name}`, 'utf-8')
    if (source.includes(`title="${title}"`)) return source
  }
  throw new Error(`No reference solution for "${title}"`)
}

test('a student builds a plan, solves a planned problem and keeps progress through a re-plan', async ({
  page,
  request,
}) => {
  test.setTimeout(300_000)
  const student = await registerViaApi(request)
  await signIn(page, student.email)

  // Without an analysis the plan has nothing to start from, and the form says where to go.
  await page.goto('/s/roadmap')
  await expect(page.getByText('No plan yet')).toBeVisible()
  await page.getByLabel(/Hours you can spare/).fill('12')
  await page.getByRole('button', { name: 'Build my plan' }).click()
  await expect(page.getByRole('link', { name: 'Analyze your resume' })).toBeVisible()

  // Analyze the sample resume for the Backend Developer role.
  await page.goto('/s/resume')
  await openPasteTab(page)
  await page.getByLabel('Resume text').fill(sampleResume())
  await chooseRole(page, 'Backend Developer')
  await page.getByRole('button', { name: 'Analyze resume' }).click()
  await expect(page.getByRole('region', { name: 'Scores' })).toBeVisible({ timeout: 90_000 })

  // The setup form becomes a plan: weeks, tasks, and a reason on every task.
  await page.goto('/s/roadmap')
  await page.getByLabel(/Hours you can spare/).fill('12')
  await page.getByRole('button', { name: 'Build my plan' }).click()
  await expect(page.getByRole('heading', { name: 'Week 1, this week' })).toBeVisible()
  await expect(page.getByText('Tasks done', { exact: true })).toBeVisible()
  await expect(page.getByText(/Why:/).first()).toBeVisible()

  // The dashboard lists the next tasks with their reasons.
  await page.goto('/s')
  await expect(page.getByRole('heading', { name: 'Next best actions' })).toBeVisible()
  await expect(page.getByRole('link', { name: /^Learn / }).first()).toBeVisible()

  // A practice task links to its problem. Solve that problem with its reference solution.
  await page.goto('/s/roadmap')
  const practice = page.getByRole('checkbox', { name: /^Solve: / }).first()
  await expect(practice).toBeVisible()
  await expect(practice).not.toBeChecked()
  const label = (
    await page.locator(`label[for="${await practice.getAttribute('id')}"]`).innerText()
  ).trim()
  const title = label.replace(/^Solve: /, '')
  await page
    .getByRole('listitem')
    .filter({ has: page.getByRole('checkbox', { name: label, exact: true }) })
    .getByRole('link', { name: 'Open' })
    .click()
  await expect(page).toHaveURL(/\/s\/practice\/coding\//)
  await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible()

  // The editor re-indents pasted multi-line code, so the reference program is sent the way the page
  // sends it: a submission through the API as this student. A freshly started API checks the runner
  // in all four languages first and answers "Runner is starting", so Submit is tried again then.
  const problemId = /\/coding\/([^/?#]+)/.exec(page.url())?.[1]
  expect(problemId).toBeTruthy()
  const login = await request.post('/api/v1/auth/login', {
    data: { identifier: student.email, password: PASSWORD },
  })
  const token = ((await login.json()) as { accessToken: string }).accessToken
  let verdict = ''
  for (let attempt = 0; attempt < 8 && verdict !== 'accepted'; attempt++) {
    const reply = await request.post(`/api/v1/student/coding/problems/${problemId}/submit`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { language: 'python', code: referenceSolution(title).replace(/\r\n/g, '\n') },
    })
    if (reply.status() === 503) {
      await page.waitForTimeout(15_000)
      continue
    }
    expect(reply.status()).toBe(201)
    verdict = ((await reply.json()) as { verdict: string }).verdict
    break
  }
  expect(verdict).toBe('accepted')

  // The task ticked itself, from the submission, and cannot be unticked by hand.
  await page.goto('/s/roadmap')
  const solved = page.getByRole('checkbox', { name: `Solve: ${title}` })
  await expect(solved).toBeChecked()
  await expect(solved).toBeDisabled()
  await expect(page.getByText('Done from your activity').first()).toBeVisible()

  // A task can also be ticked by hand.
  const learn = page.getByRole('checkbox', { name: /^Learn / }).first()
  const learnName = (
    await page.locator(`label[for="${await learn.getAttribute('id')}"]`).innerText()
  ).trim()
  await learn.click()
  await expect(page.getByRole('checkbox', { name: learnName })).toBeChecked()

  // A re-plan keeps both finished tasks and still shows the plan.
  await page.getByRole('button', { name: /Re-plan/ }).click()
  await expect(page.getByText('The plan was updated')).toBeVisible()
  await expect(page.getByRole('checkbox', { name: `Solve: ${title}` })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: learnName })).toBeChecked()
  await expect(page.getByRole('heading', { name: 'Week 1, this week' })).toBeVisible()
})
