import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/**
 * Gives every run a clean database of its own. The tests talk to `api-e2e` (port 8081), which uses
 * the `placewise_test` database, never the development one.
 *
 * Starting the API is slow (Flyway and the skill catalogue take about two minutes), so a migrated
 * database is kept as a template, `placewise_test_template`. A reset drops the test database and
 * copies the template, which takes about a second; the API keeps running and reconnects. The
 * template is rebuilt only when a migration or the seed data changes (its comment holds a hash).
 *
 * Set E2E_SKIP_RESET=1 to reuse the test database as it is (for example while debugging one spec).
 */
const ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const TEST_DB = process.env.E2E_POSTGRES_DB ?? 'placewise_test'
const TEMPLATE_DB = `${TEST_DB}_template`
const API = 'http://localhost:8081'

function env(key: string): string {
  const text = readFileSync(`${ROOT}.env`, 'utf-8')
  return new RegExp(`^${key}=(.*)$`, 'm').exec(text)?.[1]?.trim() ?? ''
}

function compose(...args: string[]) {
  return execFileSync('docker', ['compose', '--profile', 'e2e', ...args], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    encoding: 'utf-8',
  })
}

/** Runs SQL against the maintenance database and returns what psql printed. */
function sql(...statements: string[]): string {
  return compose(
    ...['exec', '-T', 'postgres', 'psql', '-U', env('POSTGRES_USER'), '-d', 'postgres'],
    ...['-At', '-v', 'ON_ERROR_STOP=1'],
    ...statements.flatMap((statement) => ['-c', statement]),
  ).trim()
}

/** A fingerprint of everything that decides what a freshly migrated database looks like. */
function schemaFingerprint(): string {
  const hash = createHash('sha1')
  for (const dir of [
    'apps/api/src/main/resources/db/migration',
    'apps/api/src/main/java/db/migration',
    'apps/api/src/main/resources/seed',
    'apps/ai-service/data',
  ]) {
    for (const name of readdirSync(`${ROOT}${dir}`).sort()) {
      hash.update(name).update(readFileSync(`${ROOT}${dir}/${name}`))
    }
  }
  return hash.digest('hex')
}

/** Waits until the API answers a request that needs the database, not just the health check. */
async function waitForApi(seconds: number) {
  const deadline = Date.now() + seconds * 1000
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${API}/api/v1/departments`)
      if (response.ok && ((await response.json()) as unknown[]).length > 0) return
    } catch {
      /* not up yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
  throw new Error(`The test API did not become ready at ${API} within ${seconds} s`)
}

/**
 * Every feature flag on. A fresh database has the features of later phases off, but the suite
 * exercises every screen. features.spec.ts switches things off and restores them itself.
 */
function enableEveryFeature() {
  compose(
    ...['exec', '-T', 'postgres', 'psql', '-U', env('POSTGRES_USER'), '-d', TEST_DB],
    ...['-At', '-v', 'ON_ERROR_STOP=1', '-c', 'UPDATE feature_flag SET enabled = true'],
  )
}

const recreateFromTemplate = () =>
  sql(
    `DROP DATABASE IF EXISTS ${TEST_DB} WITH (FORCE)`,
    `CREATE DATABASE ${TEST_DB} TEMPLATE ${TEMPLATE_DB}`,
  )

/** The slow path, taken once and again only when migrations or seed data change. */
async function buildTemplate(fingerprint: string) {
  compose('stop', 'api-e2e')
  sql(`DROP DATABASE IF EXISTS ${TEST_DB} WITH (FORCE)`, `CREATE DATABASE ${TEST_DB}`)
  compose('up', '-d', 'api-e2e')
  await waitForApi(300)
  // A database can only be copied while nobody is connected to it.
  compose('stop', 'api-e2e')
  sql(
    `DROP DATABASE IF EXISTS ${TEMPLATE_DB} WITH (FORCE)`,
    `CREATE DATABASE ${TEMPLATE_DB} TEMPLATE ${TEST_DB}`,
    `COMMENT ON DATABASE ${TEMPLATE_DB} IS '${fingerprint}'`,
  )
  recreateFromTemplate()
  compose('up', '-d', 'api-e2e')
}

export default async function globalSetup() {
  if (process.env.E2E_SKIP_RESET) return
  for (const name of [TEST_DB, TEMPLATE_DB]) {
    if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`Unsafe database name: ${name}`)
    if (name === env('POSTGRES_DB')) {
      throw new Error('The test database must not be the development database')
    }
  }
  const fingerprint = schemaFingerprint()
  const current = sql(
    `SELECT coalesce(shobj_description(oid, 'pg_database'), '') FROM pg_database WHERE datname = '${TEMPLATE_DB}'`,
  )
  if (current === fingerprint) {
    recreateFromTemplate()
    compose('up', '-d', 'api-e2e')
  } else {
    await buildTemplate(fingerprint)
  }
  await waitForApi(300)
  enableEveryFeature()
}
