import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'api',
    environment: 'node',
    // The login-lock tests hash 10 or more passwords with bcryptjs (JavaScript, cost 10): 3 to 4 s on a free CI
    // runner, so the default 5 s fails them now and then when the machine is busy. A real hang still fails.
    testTimeout: 20_000,
    include: ['src/**/*.test.ts'],
    // Integration tests need PostgreSQL and run via `npm run test:integration`
    exclude: ['src/**/*.int.test.ts'],
  },
});
