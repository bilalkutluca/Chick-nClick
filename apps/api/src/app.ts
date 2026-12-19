import { TRUSTED_PROXIES } from './trusted-proxies.js';
import { passwordResetRouter } from './password-reset-routes.js';
import type { ResetMailer } from './reset-email.js';
import express, { type NextFunction, type Request, type Response } from 'express';
import { API_PREFIX, type DatabaseHealthResponse, type HealthResponse } from '@chicken-farm/shared';
import { accountRouter, type AccountDeps } from './account-routes.js';
import type { AccountStore } from './accounts.js';
import { sendError } from './errors.js';
import { createMemoryStore } from './memory-store.js';

export interface AppDeps {
  resetMailer?: ResetMailer;
  /** Resolves when the database answers, rejects when it cannot be reached (see `pingDatabase` in db.ts) */
  pingDatabase: () => Promise<void>;
  /** Accounts, sessions and saves: PostgreSQL in the server (prisma-store.ts), memory in tests by default */
  store?: AccountStore;
  /** Server time, for tests */
  now?: () => Date;
  /** Per-IP limits, for tests */
  limits?: AccountDeps['limits'];
  /** Checks Google ID tokens (google.ts); tests pass a fake */
  verifyGoogleToken?: AccountDeps['verifyGoogleToken'];
}

/** A save document is a few kB; anything far above that is not a save */
export const BODY_LIMIT = '64kb';

export function createApp({
  pingDatabase,
  resetMailer,
  store = createMemoryStore(),
  now,
  limits,
  verifyGoogleToken,
}: AppDeps) {
  const app = express();
  // The per-IP limits count the caller's address, not a proxy's: see trusted-proxies.ts (#415)
  app.set('trust proxy', TRUSTED_PROXIES);
  app.use(express.json({ limit: BODY_LIMIT }));

  // Is the process up? Render calls this every few seconds, so it must not touch the database: a sleeping Neon
  // database would never get to sleep, and a database problem would restart a healthy server.
  app.get(`${API_PREFIX}/health`, (_req, res) => {
    const body: HealthResponse = { status: 'ok', uptimeSeconds: Math.round(process.uptime()) };
    res.json(body);
  });

  // Does the database answer? For people and for the test run after a deploy, not for Render's health check.
  app.get(`${API_PREFIX}/health/db`, async (_req, res) => {
    let body: DatabaseHealthResponse;
    try {
      await pingDatabase();
      body = { status: 'ok' };
    } catch (error) {
      // The reason goes to the log only: it can contain the host name of the database
      console.error('Database check failed:', error);
      body = { status: 'unavailable' };
    }
    res.status(body.status === 'ok' ? 200 : 503).json(body);
  });

  app.use(API_PREFIX, passwordResetRouter(store, now ?? (() => new Date()), resetMailer));
  app.use(API_PREFIX, accountRouter({ store, now, limits, verifyGoogleToken }));

  // Every other /api route, and the permanent routes behind the guest guard until they exist
  app.use(API_PREFIX, (_req, res) => {
    sendError(res, 404, 'NOT_FOUND', 'No such route.');
  });

  // A body that is not JSON, or far too big, is a 400 like any other invalid body. Anything else is logged and
  // answered with a bare 500: no stack trace or database detail reaches the caller
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- Express knows an error handler by its 4 arguments
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const type = (error as { type?: string }).type;
    if (type === 'entity.parse.failed' || type === 'entity.too.large') {
      sendError(res, 400, 'INVALID_REQUEST', 'The body is not valid JSON or too large.');
      return;
    }
    console.error('Request failed:', error);
    res.sendStatus(500);
  });

  return app;
}
