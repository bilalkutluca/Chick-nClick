import { createResetMailer } from './reset-email.js';
import { createApp } from './app.js';
import { createDb, pingDatabase } from './db.js';
import { createGoogleVerifier, googleNotConfigured } from './google.js';
import { startGuestCleanup } from './guest-cleanup.js';
import { createMemoryStore } from './memory-store.js';
import { createPrismaStore } from './prisma-store.js';

const port = Number(process.env.PORT ?? 3000);
const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl && process.env.NODE_ENV === 'production') {
  // A server without its database would keep accounts in memory and lose them on the next restart
  console.error(
    'DATABASE_URL is not set: the API does not start without its database in production.',
  );
  process.exit(1);
}
if (!databaseUrl) {
  // Staging and production never get here: the container runs the migrations first, which need the URL
  console.warn(
    'DATABASE_URL is not set: accounts and saves are kept in memory until the API stops (copy .env.example to .env).',
  );
}
const db = databaseUrl ? createDb(databaseUrl) : null;

// The OAuth client ID of the game (README, Google sign-in); without it every Google sign-in answers 401
const googleClientId = process.env.GOOGLE_CLIENT_ID;
if (!googleClientId) console.warn('GOOGLE_CLIENT_ID is not set: Google sign-in is off.');

const resetMailer = createResetMailer(process.env);
if (!resetMailer) console.warn('Password reset email is off: configure Resend.');
// One store for the routes and the guest cleanup (§6.1-6)
const store = db ? createPrismaStore(db) : createMemoryStore();
startGuestCleanup(store);

const server = createApp({
  resetMailer,
  pingDatabase: () =>
    db ? pingDatabase(db) : Promise.reject(new Error('DATABASE_URL is not set')),
  store,
  verifyGoogleToken: googleClientId ? createGoogleVerifier(googleClientId) : googleNotConfigured,
}).listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});

// In the container node is process 1, which ignores a stop signal unless it handles it. Render sends SIGTERM
// before it replaces or stops the instance: finish the open requests, close the database connections, exit.
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    console.log(`${signal}: shutting down`);
    server.close(() => {
      void (db?.$disconnect() ?? Promise.resolve()).finally(() => process.exit(0));
    });
    // Idle keep-alive connections would keep close() waiting
    server.closeIdleConnections();
  });
}
