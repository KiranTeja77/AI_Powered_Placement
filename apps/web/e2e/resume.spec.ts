import { expect, test, type Page } from '@playwright/test'
import { chooseRole, openPasteTab, registerViaApi, sampleResume, signIn } from './helpers.ts'

/** The row of one skill in the "Skills in your resume" section (matched by its exact name). */
function skillRow(page: Page, name: string) {
  return page
    .getByRole('region', { name: 'Skills in your resume' })
    .getByRole('listitem')
    .filter({ has: page.getByText(name, { exact: true }) })
}

/** The score shown for a role card, e.g. 47.1. */
async function scoreOf(page: Page, role: string): Promise<number> {
  const label = await page
    .getByRole('img', { name: new RegExp(`^${role} readiness: \\d+ out of 100`) })
    .getAttribute('aria-label')
  return parseFloat(/readiness: (\d+)/.exec(label ?? '')?.[1] ?? '')
}

const JOB_DESCRIPTION = `Backend Developer\n\nAbout us\nWe build payment software for colleges across India and care about quality.\n\nRequirements\n- Strong Python and SQL skills.\n- Hands-on experience with Docker.\n- Must know Git.\n\nNice to have\n- Redis is a plus.\n\nBenefits\n- Free lunch.\n`

test('student analyzes a resume, reads the result and corrects a skill', async ({
  page,
  request,
}) => {
  test.setTimeout(180_000)
  const student = await registerViaApi(request)
  await signIn(page, student.email)

  // The form explains itself before anything is typed.
  await page.goto('/s/resume')
  await expect(page.getByRole('heading', { name: 'Resume analyzer' })).toBeVisible()
  await expect(
    page.getByText('It never adds a skill that is not written in your text'),
  ).toBeVisible()
  await expect(page.getByText('No analyses yet')).toBeVisible()

  // Live validation: too short shows how many characters are missing, and submitting says why not.
  await openPasteTab(page)
  await page.getByLabel('Resume text').fill('Too short to analyze')
  await expect(page.getByText(/more characters needed/)).toBeVisible()
  await page.getByRole('button', { name: 'Analyze resume' }).click()
  await expect(page.getByText('Use at least 200 characters')).toBeVisible()
  await expect(page).toHaveURL(/\/s\/resume$/)

  // A valid resume and a target role.
  await openPasteTab(page)
  await page.getByLabel('Resume text').fill(sampleResume())
  await expect(page.getByText(/of 20,000 characters/)).toContainText('1,329')
  await expect(page.getByText('Ready to analyze')).toBeVisible()
  await chooseRole(page, 'Backend Developer')
  await page.getByRole('button', { name: 'Analyze resume' }).click()

  // The result: readiness with its breakdown, never the number alone.
  await expect(page).toHaveURL(/\/s\/resume\/[0-9a-f-]{36}$/)
  // The analyzer is CPU-bound; several analyses at once on one machine take a while.
  await expect(page.getByRole('region', { name: 'Scores' })).toBeVisible({
    timeout: 60_000,
  })
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText(
    'Resume analyzer',
  )
  await expect(
    page.getByRole('img', { name: /^Backend Developer readiness: \d+ out of 100/ }),
  ).toBeVisible()
  await expect(page.getByRole('img', { name: /^Resume quality: \d+ out of 100/ })).toBeVisible()
  await page.getByRole('tab', { name: 'Gaps' }).click()
  const role = page.getByRole('article', { name: 'Backend Developer' })
  await expect(role.getByText(/How Backend Developer was scored/)).toBeVisible()
  await role.getByText(/How Backend Developer was scored/).click()
  await expect(role.getByRole('table', { name: 'Breakdown for Backend Developer' })).toBeVisible()
  await expect(role.getByRole('cell', { name: /Core/ })).toBeVisible()
  await page.getByRole('tab', { name: 'Skills' }).click()

  // Skills carry their grade and the words they came from, highlighted.
  const docker = skillRow(page, 'Docker')
  await expect(docker.getByText('Applied')).toBeVisible()
  await expect(docker.locator('mark').first()).toHaveText('Docker')
  await page.getByRole('tab', { name: 'Suggestions' }).click()
  await expect(page.getByRole('heading', { name: 'Suggestions' })).toBeVisible()
  await expect(page.getByText(/Reason:/).first()).toBeVisible()

  // A job description is matched against the resume and saved in the history.
  await page.getByRole('tab', { name: 'Job match' }).click()
  await page.getByLabel('Job description').fill(JOB_DESCRIPTION)
  await page.getByRole('button', { name: 'Match job description' }).click()
  const jd = page.getByTestId('jd-result')
  await expect(jd.getByRole('img', { name: /^Job match: \d+ out of 100/ })).toBeVisible({
    timeout: 30_000,
  })
  await expect(jd.getByRole('region', { name: 'Must have' })).toContainText('Python')
  await expect(jd.getByRole('region', { name: 'Nice to have' })).toContainText('Redis')
  await expect(page.getByRole('button', { name: /^Open match: Backend Developer/ })).toBeVisible()

  // Scroll up first so the sticky top bar does not cover the breadcrumb in the capture.
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({
    path: 'e2e/audit-screenshots/resume-results-1280-light.png',
    fullPage: true,
  })

  // Remove a skill, save, and watch the gap update.
  await page.getByRole('tab', { name: 'Skills' }).click()
  const before = await scoreOf(page, 'Backend Developer')
  await page.getByRole('button', { name: 'Remove Docker' }).click()
  await expect(page.getByText('Removed, not saved')).toBeVisible()
  await expect(page.getByText('You have unsaved changes to the skill list.')).toBeVisible()
  await page.getByRole('button', { name: 'Save changes' }).click()

  await expect(page.getByText(/Changes saved\./)).toBeVisible()
  await expect(page.getByText('Recalculated with your changes.')).toBeVisible()
  await expect.poll(() => scoreOf(page, 'Backend Developer')).toBeLessThan(before)
  await expect(page.getByRole('button', { name: 'Reset to analyzer result' })).toBeVisible()

  // The edit is in the history, and survives a reload.
  await page.reload()
  await expect.poll(() => scoreOf(page, 'Backend Developer')).toBeLessThan(before)
  await page.goto('/s/resume')
  const card = page.getByRole('listitem').filter({ hasText: 'Backend Developer' }).first()
  await expect(card).toContainText('Edited')
  await card.getByRole('link', { name: /Open/ }).click()
  // The analyzer is CPU-bound; several analyses at once on one machine take a while.
  await expect(page.getByRole('region', { name: 'Scores' })).toBeVisible({
    timeout: 60_000,
  })

  // Reset returns the analyzer's own score.
  await page.getByRole('button', { name: 'Reset to analyzer result' }).click()
  await expect.poll(() => scoreOf(page, 'Backend Developer')).toBe(before)
})

test('a possible match is confirmed before it counts, and a skill can be added by hand', async ({
  page,
  request,
}) => {
  const student = await registerViaApi(request)
  await signIn(page, student.email)
  await page.goto('/s/resume')
  const text = sampleResume('15_edge_cases')
  await openPasteTab(page)
  await page.getByLabel('Resume text').fill(text)
  await chooseRole(page, 'DevOps Engineer')
  await page.getByRole('button', { name: 'Analyze resume' }).click()
  await expect(page).toHaveURL(/\/s\/resume\/[0-9a-f-]{36}$/, { timeout: 60_000 })

  // "Kubernets" is close to Kubernetes but not exact: shown as possible, not scored.
  const kubernetes = skillRow(page, 'Kubernetes')
  await expect(kubernetes.getByText(/Possible, \d+% similar/)).toBeVisible()
  await expect(kubernetes.locator('mark').first()).toHaveText('Kubernets')
  const before = await scoreOf(page, 'DevOps Engineer')

  await page.getByRole('button', { name: 'Confirm Kubernetes' }).click()
  await page.getByRole('button', { name: 'Add a skill' }).click()
  await page.getByRole('combobox', { name: 'Search skills' }).fill('Terraform')
  await page.getByRole('option', { name: 'Terraform' }).click()
  await expect(page.getByText('Added, not saved')).toBeVisible()
  await page.getByRole('button', { name: 'Save changes' }).click()

  await expect(page.getByText(/Changes saved\./)).toBeVisible()
  await expect.poll(() => scoreOf(page, 'DevOps Engineer')).toBeGreaterThan(before)
  await expect(kubernetes.getByText('Confirmed by you')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Added by you' })).toBeVisible()
})

test('the career page lists the roles with the skills each one needs', async ({
  page,
  request,
}) => {
  const student = await registerViaApi(request)
  await signIn(page, student.email)
  await page.goto('/s/career')
  await expect(page.getByRole('heading', { name: 'Career interests' })).toBeVisible()
  await expect(page.getByText('Backend Developer', { exact: true })).toBeVisible()
  await page.getByText('Backend Developer', { exact: true }).click()
  await expect(page.getByRole('heading', { name: /^Core/ }).first()).toBeVisible()
  await expect(page.getByText('REST API').first()).toBeVisible()

  await page.getByLabel('Search roles').fill('vlsi')
  await expect(page.getByText('VLSI Design Engineer', { exact: true })).toBeVisible()
  await expect(page.getByText('Backend Developer', { exact: true })).toHaveCount(0)
  await page.getByLabel('Search roles').fill('zzzz')
  await expect(page.getByText('No roles match your search.')).toBeVisible()
})

test('one student cannot open another student analysis', async ({ page, request, browser }) => {
  const owner = await registerViaApi(request)
  await signIn(page, owner.email)
  await page.goto('/s/resume')
  await openPasteTab(page)
  await page.getByLabel('Resume text').fill(sampleResume())
  await page.getByRole('button', { name: 'Analyze resume' }).click()
  await expect(page).toHaveURL(/\/s\/resume\/[0-9a-f-]{36}$/)
  const url = page.url()

  const other = await registerViaApi(request)
  const context = await browser.newContext()
  const otherPage = await context.newPage()
  await signIn(otherPage, other.email)
  await otherPage.goto(url)
  await expect(otherPage.getByText('Analysis not found')).toBeVisible()
  await context.close()
})

test('a role marked as an interest is pre-selected when analyzing a resume', async ({
  page,
  request,
}) => {
  const student = await registerViaApi(request)
  await signIn(page, student.email)

  await page.goto('/s/career')
  const mark = page.getByRole('button', { name: /Mark as interest in DevOps Engineer/ })
  await expect(mark).toBeEnabled()
  await mark.click()
  await expect(
    page.getByRole('button', { name: /Remove interest in DevOps Engineer/ }),
  ).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('1 of 22 roles marked as interests.')).toBeVisible()

  // It is saved on the server, so it is still marked after a reload...
  await page.reload()
  await expect(
    page.getByRole('button', { name: /Remove interest in DevOps Engineer/ }),
  ).toBeVisible()

  // ...and the analyzer starts from it.
  await page.goto('/s/resume')
  await openPasteTab(page)
  await expect(page.getByText(/Pre-selected from your career interests/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Target roles' })).toContainText('1 selected')
  await page.getByLabel('Resume text').fill(sampleResume())
  await page.getByRole('button', { name: 'Analyze resume' }).click()
  await expect(page).toHaveURL(/\/s\/resume\/[0-9a-f-]{36}$/)
  await expect(
    page.getByRole('img', { name: /^DevOps Engineer readiness: \d+ out of 100/ }),
  ).toBeVisible()

  // Removing the interest clears it for the next analysis.
  await page.goto('/s/career')
  await page.getByRole('button', { name: /Remove interest in DevOps Engineer/ }).click()
  await expect(
    page.getByRole('button', { name: /Mark as interest in DevOps Engineer/ }),
  ).toBeVisible()
  await page.goto('/s/resume')
  await openPasteTab(page)
  await expect(page.getByText(/Leave empty to compare your resume/)).toBeVisible()
})

test('an analysis is deleted only after confirmation, from its page and from the history', async ({
  page,
  request,
}) => {
  const student = await registerViaApi(request)
  await signIn(page, student.email)

  async function analyze() {
    await page.goto('/s/resume')
    await openPasteTab(page)
    await page.getByLabel('Resume text').fill(sampleResume())
    await page.getByRole('button', { name: 'Analyze resume' }).click()
    await expect(page).toHaveURL(/\/s\/resume\/[0-9a-f-]{36}$/)
    // The analyzer is CPU-bound; several analyses at once on one machine take a while.
    await expect(page.getByRole('region', { name: 'Scores' })).toBeVisible({
      timeout: 60_000,
    })
    return page.url()
  }

  // From the analysis page: cancel keeps it, confirm removes it and returns to the history.
  const first = await analyze()
  await page.getByRole('button', { name: 'Delete analysis', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete this analysis' })
  await expect(dialog).toContainText('cannot be undone')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveURL(first)

  await page.getByRole('button', { name: 'Delete analysis', exact: true }).click()
  await dialog.getByRole('button', { name: 'Delete analysis' }).click()
  await expect(page).toHaveURL(/\/s\/resume$/)
  await expect(page.getByText('No analyses yet')).toBeVisible()
  await page.goto(first)
  await expect(page.getByText('Analysis not found')).toBeVisible()

  // From the history cards.
  await analyze()
  await page.goto('/s/resume')
  const card = page.getByRole('listitem').filter({ hasText: 'All roles' })
  await card.getByRole('button', { name: /Delete analysis from/ }).click()
  await dialog.getByRole('button', { name: 'Delete analysis' }).click()
  await expect(page.getByText('No analyses yet')).toBeVisible()
})

const HR_RESUME = `Anita Rao
anita.rao@example.com | +91 98765 43210

Summary
Management graduate keen on people operations.

Education
MBA in Human Resources, Pune Institute, CGPA 8.1, 2025

Skills
Recruitment, Onboarding, HRIS, Payroll, Employee engagement, Microsoft Excel

Experience
HR intern, Sunrise Technologies
- Ran recruitment for 12 openings, screening candidates and coordinating interviews.
- Handled onboarding for 30 new joiners and kept employee records in the HRIS.
- Prepared monthly payroll inputs and supported performance management reviews.
- Organised employee engagement events and reported on HR analytics.
`

test('an HR resume with no chosen role is ranked into best-fit roles, and roles are grouped', async ({
  page,
  request,
}) => {
  test.setTimeout(180_000)
  const student = await registerViaApi(request)
  await signIn(page, student.email)

  await page.goto('/s/resume')
  await openPasteTab(page)
  // The picker lists the 14 technical and the 8 non-technical roles under their own headings.
  await page.getByRole('button', { name: 'Target roles' }).click()
  await expect(page.getByRole('group', { name: 'Technical', exact: true })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Non-technical', exact: true })).toContainText(
    'People Operations / HR Associate',
  )
  await page.keyboard.press('Escape')

  await page.getByLabel('Resume text').fill(HR_RESUME)
  await page.getByRole('button', { name: 'Analyze resume' }).click()
  await expect(page).toHaveURL(/\/s\/resume\/[0-9a-f-]{36}$/)

  const best = page.getByRole('list', { name: 'Best-fit roles' })
  await expect(best).toBeVisible({ timeout: 60_000 })
  await expect(
    page.getByText(/^Your resume fits People Operations \/ HR Associate best/),
  ).toBeVisible()
  await expect(best.getByRole('listitem').first()).toContainText('People Operations / HR Associate')
  await expect(best.getByRole('listitem').first()).toContainText('Non-technical')
  await page.screenshot({
    path: 'e2e/audit-screenshots/phase15-people-ops-report-1280.png',
    fullPage: true,
  })

  // One click adds the role to the interests, and the career page shows both groups.
  await best
    .getByRole('button', { name: /^Add People Operations \/ HR Associate to my interests/ })
    .click()
  await expect(
    best.getByRole('button', { name: 'People Operations / HR Associate is in your interests' }),
  ).toBeDisabled()
  await page.goto('/s/career')
  await expect(page.getByRole('heading', { name: /^Technical/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: /^Non-technical/ })).toBeVisible()
  await expect(page.getByText('1 of 22 roles marked as interests.')).toBeVisible()
})
