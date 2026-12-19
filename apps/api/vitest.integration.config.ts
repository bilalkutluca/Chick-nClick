import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Locally DATABASE_URL is in the .env of the repository root (.env.example), as for `npm run dev` and the Prisma
// CLI. A variable that is already set wins, so ci keeps its own database.
const envFile = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

// API tests against a real PostgreSQL (DATABASE_URL), e.g. from `docker compose up -d`.
export default defineConfig({
  test: {
    environment: 'node',
    // The files share one database and run side by side: the eight-player rounds of the cloud save contract take
    // about a second alone and over 5 s when the others are busy. A real hang still fails (as in vitest.config.ts).
    testTimeout: 20_000,
    include: ['src/**/*.int.test.ts'],
  },
});
