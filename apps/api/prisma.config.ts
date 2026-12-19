// Settings of the Prisma CLI (generate, migrate). The server itself connects in src/db.ts.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'prisma/config';

// Prisma 7 does not read .env files. Locally the connection string is in the .env of the repository root
// (.env.example); on Render and in CI it is a real environment variable, and there is no .env file.
const envFile = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    // Not env('DATABASE_URL'): that throws when the variable is missing, and `prisma generate` runs on every
    // `npm install`, also where there is no database (the build of the game). The migrate commands still refuse
    // to run without a URL.
    url: process.env.DATABASE_URL ?? '',
  },
});
