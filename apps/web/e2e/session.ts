import { test as base, type BrowserContext, type Page } from '@playwright/test'
import { registerAs, registerViaApi, signIn } from './helpers.ts'
import type { SignedInRole } from './routes.ts'

type StorageState = Awaited<ReturnType<BrowserContext['storageState']>>

interface Account {
  state: StorageState
}

export interface RoleOptions {
  width: number
  height: number
  theme: 'light' | 'dark'
}

/**
 * One signed-in account per role per worker, signed in once and then reused.
 *
 * The refresh cookie rotates on every page load, so one stored session cannot be shared between
 * workers (a second worker would present a token that was already replaced). Each worker therefore
 * has its own accounts, and a test hands the cookie it ended with back to the worker, so the next
 * test in that worker starts from the newest token. Tests in one worker run one after another, so
 * the cookie is never used twice at once.
 */
export const test = base.extend<
  { asRole: (role: SignedInRole, options: RoleOptions) => Promise<Page> },
  { accounts: Map<SignedInRole, Account> }
>({
  accounts: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      await use(new Map())
    },
    { scope: 'worker' },
  ],

  asRole: async ({ browser, request, accounts, baseURL }, use) => {
    const open: { role: SignedInRole; context: BrowserContext }[] = []

    // eslint-disable-next-line react-hooks/rules-of-hooks -- Playwright's `use`, not a React hook
    await use(async (role, { width, height, theme }) => {
      let account = accounts.get(role)
      if (!account) {
        const user =
          role === 'STUDENT'
            ? { ...(await registerViaApi(request)), home: /\/s$/ }
            : await registerAs(request, role)
        const setup = await browser.newContext({ baseURL })
        await signIn(await setup.newPage(), user.email, user.home)
        account = { state: await setup.storageState() }
        await setup.close()
        accounts.set(role, account)
      }
      const context = await browser.newContext({
        baseURL,
        storageState: account.state,
        viewport: { width, height },
      })
      await context.addInitScript((t) => localStorage.setItem('theme', t), theme)
      open.push({ role, context })
      return context.newPage()
    })

    for (const { role, context } of open) {
      try {
        accounts.set(role, { state: await context.storageState() })
      } finally {
        await context.close()
      }
    }
  },
})

export { expect } from '@playwright/test'
