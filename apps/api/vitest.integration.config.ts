import { defineConfig } from 'vitest/config';

// API tests against a real PostgreSQL (DATABASE_URL), e.g. from `docker compose up -d`.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.int.test.ts'],
  },
});
