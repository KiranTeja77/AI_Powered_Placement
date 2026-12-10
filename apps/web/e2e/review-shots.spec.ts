import { execFileSync } from 'node:child_process'
import { expect, test, type APIRequestContext } from '@playwright/test'
import {
  adminToken,
  newStudent,
  PASSWORD,
  registerAs,
  registerViaApi,
  signIn,
  signInAsAdmin,
} from './helpers.ts'

/**
 * Review screenshots at 1280 px, light: /admin/users (with a realistic set of accounts),
 * /f/questions and /s. Written to e2e/screenshots/review/<label>-*.png, and only when
 * REVIEW_SHOTS is set to a label such as "before" or "after". Runs against the test database.
 */
const LABEL = process.env.REVIEW_SHOTS
test.skip(!LABEL, 'set REVIEW_SHOTS=before|after')
test.use({ viewport: { width: 1280, height: 800 }, colorScheme: 'light' })

const dir = 'e2e/screenshots/review'
const STUDENTS = [
  'Asha Verma',
  'Ravi Kulkarni',
  'Meera Nair',
  'Kiran Patel',
  'Leela Reddy',
  'Arjun Mehta',
  'Divya Iyer',
  'Nikhil Rao',
]

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('theme', 'light'))
})

async function seedAccounts(request: APIRequestContext) {
  for (const name of STUDENTS) {
    const s = newStudent()
    await registerViaApi(request, { ...s, name })
  }
  const token = await adminToken(request)
  const departments = (await (await request.get('/api/v1/departments')).json()) as { id: string }[]
  const staff: [string, string, string][] = [
    ['Dr Sunita Rao', 'FACULTY', 'sunita.rao'],
    ['Prof Anand Kumar', 'FACULTY', 'anand.kumar'],
    ['Priya Nambiar', 'TP_HEAD', 'priya.nambiar'],
    ['Rohan Gupta', 'RECRUITER', 'rohan.gupta'],
  ]
  for (const [i, [fullName, role, local]] of staff.entries()) {
    await request.post('/api/v1/admin/users', {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        fullName,
        email: `${local}.${Date.now().toString(36)}@college.edu`,
        role,
        departmentId: role === 'FACULTY' ? departments[i % departments.length]!.id : undefined,
      },
    })
  }
}

test('admin users', async ({ page, request }) => {
  test.setTimeout(240_000)
  await seedAccounts(request)
  await signInAsAdmin(page)
  await page.goto('/admin/users')
  await expect(page.getByRole('heading', { name: 'Users', level: 1 })).toBeVisible()
  await expect(page.getByText('Asha Verma').first()).toBeVisible()
  await page.waitForLoadState('networkidle')
  await page.screenshot({ path: `${dir}/${LABEL}-admin-users.png` })
})

test('faculty questions', async ({ page, request }) => {
  const faculty = await registerAs(request, 'FACULTY')
  await signIn(page, faculty.email, faculty.home)
  await page.goto('/f/questions')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.waitForLoadState('networkidle')
  await page.screenshot({ path: `${dir}/${LABEL}-faculty-questions.png` })
})

test('student overview', async ({ page, request }) => {
  const student = await registerViaApi(request, { ...newStudent(), name: 'Asha Verma' })
  await signIn(page, student.email, /\/s$/, PASSWORD)
  await expect(page.getByRole('heading', { name: 'Overview', level: 1 })).toBeVisible()
  await expect(page.getByText(/[0-9] of 5/).first()).toBeVisible()
  await expect(page.getByRole('status')).toHaveCount(0)
  await page.screenshot({ path: `${dir}/${LABEL}-student-overview.png` })
})

/**
 * The admin overview needs history to show anything. In the test database only, spread the
 * accounts over the last ten weeks and add sign-ins over the last month, then take the shot.
 */
test('admin overview', async ({ page, request }) => {
  test.setTimeout(240_000)
  await seedAccounts(request)
  const sql = `
    UPDATE app_user SET created_at = now() - (floor(random() * 70) || ' days')::interval
      WHERE email NOT LIKE 'admin%';
    INSERT INTO sign_in_event (user_id, signed_in_at)
      SELECT u.id, now() - (floor(random() * 30) || ' days')::interval - (floor(random() * 20) || ' hours')::interval
      FROM app_user u, generate_series(1, 6) g;`
  execFileSync('docker', [
    'exec',
    'placewise-postgres-1',
    'psql',
    '-U',
    process.env.POSTGRES_USER ?? 'placewise',
    '-d',
    'placewise_test',
    '-c',
    sql,
  ])
  await signInAsAdmin(page)
  await page.goto('/admin')
  await expect(page.getByRole('heading', { name: 'New accounts' })).toBeVisible()
  await page.waitForLoadState('networkidle')
  await page.screenshot({ path: `${dir}/${LABEL}-admin-overview.png`, fullPage: true })
})
