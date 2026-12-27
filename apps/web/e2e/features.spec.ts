import { expect, test } from '@playwright/test'
import { registerViaApi, signIn, signInAsAdmin } from './helpers.ts'

/**
 * The feature manager end to end: an admin switches a feature off and a student loses it at once,
 * then a preset brings it back. It changes switches for everyone, so it has its own Playwright
 * project that runs alone after all the other specs (see playwright.config.ts).
 */
test('an admin switches Mock tests off and a student loses it, then a preset restores it', async ({
  browser,
  request,
}) => {
  test.setTimeout(180_000)

  const studentContext = await browser.newContext()
  const student = await studentContext.newPage()
  await signIn(student, (await registerViaApi(request)).email)
  await expect(student.getByRole('link', { name: 'Assessments' })).toBeVisible()
  await student.goto('/s/assessments')
  await expect(student.getByRole('heading', { name: 'Assessments', level: 1 })).toBeVisible()

  const adminContext = await browser.newContext()
  const admin = await adminContext.newPage()
  await signInAsAdmin(admin)
  await admin.goto('/admin/features')
  await expect(admin.getByRole('heading', { name: 'Features', level: 1 })).toBeVisible()

  // Save the current state, so it can be brought back with one click.
  await admin.getByRole('button', { name: 'Save current state' }).click()
  const save = admin.getByRole('dialog', { name: 'Save as a preset' })
  const presetName = `E2E all on ${Date.now().toString(36)}`
  await save.getByLabel('Name').fill(presetName)
  await save.getByRole('button', { name: 'Save preset' }).click()
  await expect(admin.getByRole('button', { name: `Apply ${presetName}` })).toBeVisible()

  // Mock tests has features that rely on it, so turning it off asks first and names them.
  await admin.getByRole('switch', { name: 'Mock tests', exact: true }).click()
  const confirm = admin.getByRole('dialog', { name: 'Turn off Mock tests?' })
  await expect(confirm.getByText('Results and progress')).toBeVisible()
  await expect(confirm.getByText('Proctoring', { exact: true })).toBeVisible()
  await confirm.getByRole('button', { name: /^Turn off \d+ features$/ }).click()
  await expect(admin.getByRole('switch', { name: 'Mock tests', exact: true })).toHaveAttribute(
    'aria-checked',
    'false',
  )
  await expect(admin.getByText(/turned off Mock tests/)).toBeVisible()
  // A feature that needs Mock tests cannot be switched back on by itself.
  await expect(admin.getByRole('switch', { name: 'Proctoring', exact: true })).toBeDisabled()

  // The student loses the screen: no link, and the page is a 404.
  await student.reload()
  await expect(student.getByRole('link', { name: 'Assessments' })).toHaveCount(0)
  await student.goto('/s/assessments')
  await expect(student.getByText('Page not found')).toBeVisible()
  const mine = await student.request.get('/api/v1/features', {
    headers: { Authorization: `Bearer ${await accessToken(student)}` },
  })
  expect(((await mine.json()) as { enabled: string[] }).enabled).not.toContain(
    'assessments.mock_tests',
  )

  // The preset shows what it will change before it changes it, then restores everything.
  await admin.getByRole('button', { name: `Apply ${presetName}` }).click()
  const apply = admin.getByRole('dialog', { name: `Apply ${presetName}?` })
  await expect(apply.getByText('Mock tests')).toBeVisible()
  await apply.getByRole('button', { name: 'Apply preset' }).click()
  await expect(admin.getByRole('switch', { name: 'Mock tests', exact: true })).toHaveAttribute(
    'aria-checked',
    'true',
  )
  await expect(admin.getByRole('switch', { name: 'Proctoring', exact: true })).toHaveAttribute(
    'aria-checked',
    'true',
  )

  await student.goto('/s')
  await expect(student.getByRole('link', { name: 'Assessments' })).toBeVisible()
  await student.goto('/s/assessments')
  await expect(student.getByRole('heading', { name: 'Assessments', level: 1 })).toBeVisible()

  await studentContext.close()
  await adminContext.close()
})

/** The access token lives in memory only, so ask the app for a fresh one with the refresh cookie. */
async function accessToken(page: import('@playwright/test').Page): Promise<string> {
  const response = await page.request.post('/api/v1/auth/refresh')
  expect(response.status()).toBe(200)
  return ((await response.json()) as { accessToken: string }).accessToken
}
