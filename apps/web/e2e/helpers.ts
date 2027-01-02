import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, type APIRequestContext, type Page } from '@playwright/test'

export const PASSWORD = 'E2eSecret42'

/** A realistic resume: the analyzer's own test fixture, so e2e and unit tests share one source. */
export function sampleResume(name = '01_cse_fullstack'): string {
  const path = fileURLToPath(
    new URL(`../../ai-service/tests/fixtures/resumes/${name}.txt`, import.meta.url),
  )
  return readFileSync(path, 'utf-8')
}

/** Unique per run so repeated runs against the same database do not collide. */
export function newStudent() {
  const id = `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`
  return {
    email: `e2e.${id}@college.edu`,
    rollNo: `E2E${id}`.toUpperCase().slice(0, 20),
    name: 'E2E Student',
  }
}

/** Registers a student through the API, which is faster and less brittle than the form. */
export async function registerViaApi(request: APIRequestContext, student = newStudent()) {
  const departments = await (await request.get('/api/v1/departments')).json()
  const response = await request.post('/api/v1/auth/register', {
    data: {
      fullName: student.name,
      email: student.email,
      rollNo: student.rollNo,
      departmentId: departments[0].id,
      graduationYear: 2027,
      password: PASSWORD,
    },
  })
  expect(response.status()).toBe(201)
  return student
}

export async function signIn(
  page: Page,
  identifier: string,
  home: RegExp = /\/s$/,
  password: string = PASSWORD,
) {
  await page.goto('/login')
  await page.getByLabel('Email or roll number').fill(identifier)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(home)
}

/** Picks one target role in the multi-select. */
export async function chooseRole(page: Page, name: string) {
  await page.getByRole('button', { name: 'Target roles' }).click()
  await page.getByRole('option', { name: new RegExp(name) }).click()
  await page.keyboard.press('Escape')
}

const HOMES = {
  FACULTY: /\/f$/,
  TP_HEAD: /\/tp$/,
  RECRUITER: /\/r$/,
  ADMIN: /\/admin$/,
} as const
export type StaffRole = keyof typeof HOMES

const MAILPIT = 'http://localhost:8025'

/** The seeded administrator's credentials, from the same .env the stack runs with. */
export function adminCredentials() {
  const text = readFileSync(fileURLToPath(new URL('../../../.env', import.meta.url)), 'utf-8')
  const value = (key: string) => new RegExp(`^${key}=(.*)$`, 'm').exec(text)?.[1]?.trim() ?? ''
  return { email: value('ADMIN_EMAIL'), password: value('ADMIN_PASSWORD') }
}

/** Signs in as the seeded administrator through the API and returns an access token. */
export async function adminToken(request: APIRequestContext): Promise<string> {
  const { email, password } = adminCredentials()
  const response = await request.post('/api/v1/auth/login', {
    data: { identifier: email, password },
  })
  expect(response.status(), 'the seeded admin must be able to sign in').toBe(200)
  return (await response.json()).accessToken as string
}

/** Waits for the set-password email to arrive in Mailpit and returns the token in its link. */
export async function setPasswordToken(request: APIRequestContext, email: string): Promise<string> {
  for (let attempt = 0; attempt < 40; attempt++) {
    const found = await request.get(
      `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`,
    )
    const messages = ((await found.json()).messages ?? []) as { ID: string }[]
    if (messages.length > 0) {
      const message = await (
        await request.get(`${MAILPIT}/api/v1/message/${messages[0]!.ID}`)
      ).json()
      const token = /set-password\?token=([A-Za-z0-9_-]+)/.exec(message.Text as string)?.[1]
      if (token) return token
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error(`No set-password email reached Mailpit for ${email}`)
}

/**
 * Creates a staff account the way an administrator does: through the admin API, signed in as the
 * seeded admin. The account gets no password from us. The set-password email lands in Mailpit, and
 * the token from its link is used to choose one, exactly as the person would.
 */
export async function registerAs(request: APIRequestContext, role: StaffRole) {
  const token = await adminToken(request)
  const id = `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`
  const email = `e2e.${role.toLowerCase()}.${id}@college.edu`
  const departmentId =
    role === 'FACULTY' ? (await (await request.get('/api/v1/departments')).json())[0].id : undefined
  const created = await request.post('/api/v1/admin/users', {
    headers: { Authorization: `Bearer ${token}` },
    data: { fullName: `E2E ${role}`, email, role, departmentId },
  })
  expect(created.status(), await created.text()).toBe(201)
  const reset = await request.post('/api/v1/auth/reset-password', {
    data: { token: await setPasswordToken(request, email), newPassword: PASSWORD },
  })
  expect(reset.status()).toBe(204)
  return { email, name: `E2E ${role}`, home: HOMES[role] }
}

/** Signs the seeded administrator in through the sign-in form. */
export async function signInAsAdmin(page: Page) {
  const { email, password } = adminCredentials()
  await signIn(page, email, HOMES.ADMIN, password)
}

/**
 * Uploading a file is the main way to add a resume, so pasting text sits on the second tab. Specs
 * that paste open that tab first; it is not there when resume.upload is off, which is fine too.
 */
export async function openPasteTab(page: Page) {
  // The tabs appear once the feature flags have loaded; with the upload flag off there are none
  // and the paste form is already shown.
  const tab = page.getByRole('tab', { name: 'Paste text' })
  const textbox = page.getByLabel('Resume text')
  await tab.or(textbox).first().waitFor()
  if ((await tab.count()) > 0 && (await tab.getAttribute('aria-selected')) !== 'true') {
    await tab.click()
  }
}

/** A `datetime-local` value, `hours` from now, in the browser's own time zone. */
function localTime(hours: number): string {
  const d = new Date(Date.now() + hours * 3_600_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export async function createQuestion(page: Page, text: string) {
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

export interface ProctoringChoice {
  level: 'basic' | 'strict'
  warningLimit?: string
  autoSubmit?: boolean
  allowBasicFallback?: boolean
}

export async function publishAssessment(
  page: Page,
  title: string,
  questionText: string,
  totalMarks = '1',
  proctoring?: ProctoringChoice,
) {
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
  await expect(page.getByLabel('Total marks')).toHaveValue(totalMarks)
  if (proctoring) {
    await page.getByRole('radio', { name: new RegExp(proctoring.level, 'i') }).click()
    if (proctoring.warningLimit)
      await page.getByLabel('Warning limit').fill(proctoring.warningLimit)
    if (proctoring.autoSubmit)
      await page.getByRole('switch', { name: 'Submit when the limit is reached' }).click()
    if (proctoring.allowBasicFallback)
      await page
        .getByRole('switch', { name: 'Allow the basic level if the camera is not available' })
        .click()
  }
  await page.getByRole('button', { name: 'Publish' }).click()
  await expect(page).toHaveURL(/\/f\/assessments$/)
}

export async function startUrl(page: Page, title: string) {
  await page.goto('/s/assessments')
  const link = page.getByRole('link', { name: new RegExp(`Start.*${title}`) }).first()
  return (await link.getAttribute('href'))!
}

/** The consent screen, the camera step when there is one, full screen, then Start. */
export async function startTest(page: Page, href: string, { camera }: { camera: boolean }) {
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
