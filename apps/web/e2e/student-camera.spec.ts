import { expect, test } from '@playwright/test'
import { createQuestion, publishAssessment, registerAs, registerViaApi, signIn } from './helpers.ts'

// A fake camera and microphone, so the real check runs without hardware.
test.use({
  launchOptions: {
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  },
  permissions: ['camera', 'microphone'],
})

test('Start unlocks only after consent, devices and full screen, then opens the test', async ({
  browser,
  page,
  request,
}) => {
  test.setTimeout(180_000)
  const id = Date.now().toString(36)
  const questionText = `E2E camera ${id}: what is 6 times 7?`
  const title = `E2E camera test ${id}`

  // Faculty publishes a one-question test, in a separate browser context.
  const facultyContext = await browser.newContext()
  const faculty = await facultyContext.newPage()
  const staff = await registerAs(request, 'FACULTY')
  await signIn(faculty, staff.email, staff.home)
  await createQuestion(faculty, questionText)
  await publishAssessment(faculty, title, questionText)
  await facultyContext.close()

  const student = await registerViaApi(request)
  await signIn(page, student.email)
  await page.goto('/s/assessments')
  const startLink = page.getByRole('link', { name: new RegExp(`Start.*${title}`) }).first()
  await page.goto((await startLink.getAttribute('href'))!)
  const start = page.getByRole('button', { name: 'Start assessment' })
  await expect(start).toBeDisabled()

  await page.getByRole('checkbox', { name: /I have read what is monitored/ }).click()
  await expect(start).toBeDisabled()

  await page.getByRole('button', { name: 'Check camera and microphone' }).click()
  await expect(page.getByLabel('Camera preview')).toBeVisible()
  await expect(page.getByText('Camera and microphone are working.')).toBeVisible()
  await expect(start).toBeDisabled()

  await page.getByRole('button', { name: 'Enter full screen' }).click()
  await expect(page.getByRole('button', { name: 'Leave full screen' })).toBeVisible()
  await expect(start).toBeEnabled()

  await start.click()
  await expect(page).toHaveURL(/\/s\/assessments\/[^/]+\/take$/)
  await expect(page.getByText(questionText)).toBeVisible()
})
