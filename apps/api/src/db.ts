// The server's connection to PostgreSQL (ADR 0001, ADR 0002): Prisma with the `pg` driver adapter.
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';

/**
 * How long a new connection may take. Neon stops the database after 5 idle minutes and needs a few seconds to
 * start it again (ADR 0002); `pg` itself would wait forever.
 */
export const CONNECT_TIMEOUT_MS = 10_000;

export type Db = PrismaClient;

/**
 * Asks `pg` for the strict TLS mode by name. Neon's connection string says `sslmode=require`. `pg` 8 reads that
 * as `verify-full` (it checks the certificate and the host name) but warns at every start that `pg` 9 will read it
 * as "encrypt without checking who answers". With `verify-full` spelled out, an upgrade of `pg` cannot weaken the
 * connection, and the warning is gone. A string without `sslmode=require` (local docker) stays as it is.
 *
 * Only the server's driver gets this. DATABASE_URL itself must keep `require`: the Prisma CLI, which applies the
 * migrations, does not know `verify-full` and would connect without asking for TLS.
 */
export function withVerifiedTls(connectionString: string): string {
  const queryStart = connectionString.indexOf('?');
  if (queryStart === -1) return connectionString;
  const query = connectionString
    .slice(queryStart + 1)
    .split('&')
    .map((parameter) => (parameter === 'sslmode=require' ? 'sslmode=verify-full' : parameter))
    .join('&');
  return `${connectionString.slice(0, queryStart)}?${query}`;
}

/** Opens no connection yet: the pool connects on the first query. */
export function createDb(connectionString: string): Db {
  const adapter = new PrismaPg({
    connectionString: withVerifiedTls(connectionString),
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
  });
  return new PrismaClient({ adapter });
}

/** Resolves when the database answers a query, rejects when it cannot be reached. */
export async function pingDatabase(db: Db): Promise<void> {
  await db.$queryRaw`SELECT 1`;
}
