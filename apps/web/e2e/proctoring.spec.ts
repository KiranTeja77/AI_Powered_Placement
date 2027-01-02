import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'
import {
  createQuestion,
  publishAssessment,
  registerAs,
  registerViaApi,
  signIn,
  type ProctoringChoice,
} from './helpers.ts'

// A fake camera, so the camera check runs without hardware. The fake picture has no face in it.
test.use({
  launchOptions: {
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  },
  permissions: ['camera'],
})

const SHOTS = process.env.PHASE4_SHOTS
  ? fileURLToPath(new URL('../../../docs/screenshots/phase4/', import.meta.url))
  : null
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}${name}-1280.png` })
}

/** Faculty publishes a one-question test with the given proctoring; returns the title. */
async function publishProctored(
  browser: import('@playwright/test').Browser,
  request: import('@playwright/test').APIRequestContext,
  proctoring: ProctoringChoice,
) {
  const id = Date.now().toString(36) + Math.floor(Math.random() * 100)
  const questionText = `E2E proctor ${id}: what is 6 times 7?`
  const title = `E2E proctored ${id}`
  const context = await browser.newContext()
  const faculty = await context.newPage()
  const staff = await registerAs(request, 'FACULTY')
  await signIn(faculty, staff.email, staff.home)
  await createQuestion(faculty, questionText)
  await publishAssessment(faculty, title, questionText, '1', proctoring)
  return { title, questionText, faculty, staff, context }
}

async function startUrl(page: Page, title: string) {
  await page.goto('/s/assessments')
  const link = page.getByRole('link', { name: new RegExp(`Start.*${title}`) }).first()
  return (await link.getAttribute('href'))!
}

/** The consent screen, the camera step when there is one, full screen, then Start. */
async function startTest(page: Page, href: string, { camera }: { camera: boolean }) {
  await page.goto(href)
  const start = page.getByRole('button', { name: 'Start assessment' })
  await expect(start).toBeDisabled()
  await page.getByRole('checkbox', { name: /I have read what is checked/ }).click()
  if (camera) {
    await page.getByRole('button', { name: 'Check camera' }).click()
    await expect(page.getByText('The camera is working.')).toBeVisible()
  }
  await page.getByRole('button', { name: 'Enter full screen' }).click()
  await expect(start).toBeEnabled()
}

/** What a tab switch looks like to the page: it becomes hidden and the browser says so. */
async function switchAway(page: Page) {
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

test('basic: the consent screen gates the start, and a tab switch is logged and shown as a warning', async ({
  browser,
  page,
  request,
}) => {
  test.setTimeout(180_000)
  const { title, questionText, context } = await publishProctored(browser, request, {
    level: 'basic',
    warningLimit: '5',
  })
  await context.close()
  await signIn(page, (await registerViaApi(request)).email)
  const href = await startUrl(page, title)
  await startTest(page, href, { camera: false })
  await expect(page.getByText(/Stored: the type of each event/)).toBeVisible()
  await expect(page.getByText(/Never stored or sent: video, pictures, audio/)).toBeVisible()
  await shot(page, 'consent')
  await page.getByRole('button', { name: 'Start assessment' }).click()
  await expect(page).toHaveURL(/\/take$/)
  await expect(page.getByText(questionText)).toBeVisible()
  await expect(page.getByRole('region', { name: 'Proctoring' })).toContainText('Proctoring: Basic')

  const logged = page.waitForResponse(
    (r) => r.request().method() === 'POST' && /\/attempts\/[^/]+\/events$/.test(r.url()),
  )
  await switchAway(page)
  expect((await logged).status()).toBe(200)
  await expect(page.getByRole('alert').filter({ hasText: 'Warning 1 of 5' })).toContainText(
    'You switched to another tab or window.',
  )
  await expect(page.getByText('Warnings 1 of 5')).toBeVisible()
  await shot(page, 'warning')
})

test('the warning limit submits the test, the student sees the events, the teacher sees the report', async ({
  browser,
  page,
  request,
}) => {
  test.setTimeout(240_000)
  const { title, questionText, faculty, context } = await publishProctored(browser, request, {
    level: 'basic',
    warningLimit: '2',
    autoSubmit: true,
  })
  const student = await registerViaApi(request)
  await signIn(page, student.email)
  await startTest(page, await startUrl(page, title), { camera: false })
  await page.getByRole('button', { name: 'Start assessment' }).click()
  await expect(page.getByText(questionText)).toBeVisible()

  // Two counted events: a blocked copy and the right-click menu.
  await page.evaluate(() =>
    document.dispatchEvent(new ClipboardEvent('copy', { bubbles: true, cancelable: true })),
  )
  await expect(page.getByText('Warnings 1 of 2')).toBeVisible()
  await page.getByText(questionText).click({ button: 'right' })

  await expect(page).toHaveURL(/\/s\/results\//)
  await expect(page.getByText('Monitoring during this test')).toBeVisible()
  await expect(page.getByText(/submitted when the warning limit was reached/)).toBeVisible()
  await expect(page.getByText(/Copying is turned off/)).toBeVisible()

  await faculty.goto('/f/proctoring')
  await expect(faculty.getByRole('heading', { name: 'Integrity reports', level: 1 })).toBeVisible()
  await faculty.getByLabel('Test').selectOption({ label: title })
  const row = faculty.getByRole('row').filter({ hasText: student.rollNo })
  await expect(row).toContainText('2 of 2')
  await expect(row).toContainText('Yes')
  await row.getByRole('button', { name: /Review/ }).click()
  await expect(faculty.getByText('Event timeline')).toBeVisible()
  await expect(faculty.getByText(/Submitted when the warning limit was reached/)).toBeVisible()
  await expect(faculty.getByRole('note')).toContainText('not proof')
  await shot(faculty, 'integrity-report')
  await context.close()
})

test('a second tab pauses the first', async ({ browser, page, request }) => {
  test.setTimeout(180_000)
  const { title, questionText, context } = await publishProctored(browser, request, {
    level: 'basic',
  })
  await context.close()
  await signIn(page, (await registerViaApi(request)).email)
  await startTest(page, await startUrl(page, title), { camera: false })
  await page.getByRole('button', { name: 'Start assessment' }).click()
  await expect(page.getByText(questionText)).toBeVisible()

  // The same student opens the test in another tab.
  const second = await page.context().newPage()
  await second.goto(page.url())
  await expect(second.getByText(questionText)).toBeVisible()
  await expect(second.getByRole('alertdialog')).toHaveCount(0)

  // The first tab learns it when it next saves an answer.
  await page.getByLabel('Your answer (a number)').fill('42')
  await expect(page.getByRole('alertdialog', { name: /open in another tab/ })).toBeVisible()
  await shot(page, 'second-tab')
  await second.close()
})

test('strict: the camera check runs in the browser and a picture with no face raises a warning', async ({
  browser,
  page,
  request,
}) => {
  test.setTimeout(240_000)
  const { title, questionText, context } = await publishProctored(browser, request, {
    level: 'strict',
    warningLimit: '5',
  })
  await context.close()
  // Chromium's fake camera draws a pattern that the face detector sometimes takes for a face, so the
  // camera is replaced by a plain grey picture, which never has one. No real person's face is used.
  await page.addInitScript(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 320
    canvas.height = 240
    const draw = canvas.getContext('2d')!
    const paint = () => {
      draw.fillStyle = '#808080'
      draw.fillRect(0, 0, 320, 240)
      requestAnimationFrame(paint)
    }
    paint()
    navigator.mediaDevices.getUserMedia = () => Promise.resolve(canvas.captureStream(10))
  })
  const uploads: string[] = []
  page.on('request', (r) => {
    if (r.method() !== 'GET' && /\/(events|answers)/.test(r.url())) uploads.push(r.postData() ?? '')
  })
  await signIn(page, (await registerViaApi(request)).email)
  await startTest(page, await startUrl(page, title), { camera: true })
  await page.getByRole('button', { name: 'Start assessment' }).click()
  await expect(page.getByText(questionText)).toBeVisible()
  await expect(page.getByText(/Camera check is on/)).toBeVisible({ timeout: 60_000 })
  // Three seconds with no face is a warning. Only its name reaches the server.
  await expect(page.getByRole('alert').filter({ hasText: 'No face was seen' })).toBeVisible({
    timeout: 60_000,
  })
  for (const body of uploads) expect(body).not.toMatch(/data:image|blob:|base64/)
  await shot(page, 'strict-warning')
})
