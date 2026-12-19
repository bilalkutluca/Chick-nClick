// Brings the database up to date when the container starts (PBI-22). Render's free plan has no pre-deploy command,
// and the free instance sleeps: it starts again on the first request after 15 idle minutes. Running the Prisma
// CLI on every start costs about 25 seconds on its 0.1 CPU, so the server first asks the database which
// migrations it has, and starts the CLI only for a build that brings a new one. Prisma alone applies migrations.
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createDb, type Db } from './db.js';

/** apps/api, where prisma.config.ts and prisma/migrations are; this file runs from src/ or dist/ */
const API_DIR = fileURLToPath(new URL('..', import.meta.url));
const MIGRATIONS_DIR = fileURLToPath(new URL('../prisma/migrations', import.meta.url));

/** The migrations of this build: the folders of prisma/migrations, oldest first (their names start with a time). */
export function migrationNames(dir: string = MIGRATIONS_DIR): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));
}

/**
 * The migrations the database has applied completely, from Prisma's own table. A failed or rolled-back one does
 * not count. Rejects when the table does not exist yet (a new database) or the database cannot be reached.
 */
export async function appliedMigrations(db: Db): Promise<string[]> {
  const rows = await db.$queryRaw<{ migration_name: string }[]>`
    SELECT migration_name FROM _prisma_migrations
    WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
  return rows.map((row) => row.migration_name);
}

/** The migrations of this build that the database does not have yet. */
export function pendingMigrations(wanted: readonly string[], applied: readonly string[]): string[] {
  return wanted.filter((name) => !applied.includes(name));
}

/** `prisma migrate deploy`: applies every migration that is not applied yet, in order. Rejects when it fails. */
export function runMigrateDeploy(): Promise<void> {
  const cli = createRequire(import.meta.url).resolve('prisma/build/index.js');
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli, 'migrate', 'deploy'], {
      cwd: API_DIR,
      stdio: 'inherit',
    });
    child.on('error', reject);
    child.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`prisma migrate deploy exited with code ${code}`)),
    );
  });
}

export interface MigrateOptions {
  wanted: readonly string[];
  /** Rejects when the answer is not known, e.g. on a new database */
  applied: () => Promise<readonly string[]>;
  deploy: () => Promise<void>;
  log?: (message: string) => void;
}

/**
 * Runs the migrations if this build has one the database lacks. When in doubt it runs them: `migrate deploy` does
 * nothing if there is nothing to do, and reports a failed migration or an unreachable database properly.
 * Returns whether the CLI ran.
 */
export async function migrateIfNeeded({
  wanted,
  applied,
  deploy,
  log = console.log,
}: MigrateOptions): Promise<boolean> {
  let pending: string[];
  try {
    pending = pendingMigrations(wanted, await applied());
  } catch {
    log('Cannot read the applied migrations (a new database?): running prisma migrate deploy.');
    await deploy();
    return true;
  }
  if (pending.length === 0) {
    log(`No migration to apply: the database has all ${wanted.length} of this build.`);
    return false;
  }
  log(`Migrations to apply: ${pending.join(', ')}`);
  await deploy();
  return true;
}

/** What the container does before the server starts. Rejects without a database URL or when a migration fails. */
export async function migrateOnStart(databaseUrl: string | undefined): Promise<void> {
  if (!databaseUrl)
    throw new Error('DATABASE_URL is not set (ADR 0002: a secret of the API service)');
  const db = createDb(databaseUrl);
  try {
    await migrateIfNeeded({
      wanted: migrationNames(),
      applied: () => appliedMigrations(db),
      deploy: runMigrateDeploy,
    });
  } finally {
    await db.$disconnect();
  }
}
