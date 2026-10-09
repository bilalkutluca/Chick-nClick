import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'api',
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Integration tests need PostgreSQL and run via `npm run test:integration`
    exclude: ['src/**/*.int.test.ts'],
  },
});
