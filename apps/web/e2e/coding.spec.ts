import { expect, test } from '@playwright/test'
import { registerViaApi, signIn } from './helpers.ts'

// Needs the code runner (docker compose --profile coding), which the normal e2e job does not start.
// The `coding` job in CI sets E2E_CODING=1; locally, start Piston and set it yourself.
test.skip(!process.env.E2E_CODING, 'needs the Piston code runner; set E2E_CODING=1')

const SOLUTION = `import sys
t = sys.stdin.read().split()
n = int(t[0])
print(sum(v for v in map(int, t[1:1 + n]) if v % 2 == 0))
`

test('a student solves an easy problem in Python and is told Accepted', async ({
  page,
  request,
}) => {
  test.setTimeout(180_000)
  await signIn(page, (await registerViaApi(request)).email)
  await page.goto('/s/practice')
  await page.getByRole('textbox', { name: 'Search problems' }).fill('Sum of the even numbers')
  await page.getByText('Sum of the even numbers').first().click()
  await expect(page).toHaveURL(/\/s\/practice\/coding\//)
  await expect(
    page.getByRole('heading', { name: 'Sum of the even numbers', level: 1 }),
  ).toBeVisible()

  // Replace the starter code. insertText types like a paste, so the editor adds no indentation.
  const editor = page.locator('.monaco-editor').first()
  await editor.click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(SOLUTION)

  // A wrong program first is not needed: Run on the samples, then Submit against the hidden tests.
  await page.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(page.getByText('2 of 2 sample tests passed')).toBeVisible({ timeout: 60_000 })

  await page.getByRole('button', { name: 'Submit', exact: true }).click()
  await expect(page.getByText('Accepted').first()).toBeVisible({ timeout: 90_000 })
  await expect(page.getByText('Hidden 1')).toBeVisible()
  // The attempt is kept in the history and the problem now shows as solved.
  await expect(page.getByRole('button', { name: 'Load code' }).first()).toBeVisible()
  await page.goto('/s/practice')
  await expect(page.getByText('Solved').first()).toBeVisible()
})
