import { defineConfig } from 'vitest/config';

// `npm run test` runs the unit tests of every app/package that has a Vitest config.
export default defineConfig({
  test: {
    projects: ['apps/*/{vite,vitest}.config.ts', 'packages/*/vitest.config.ts'],
    coverage: {
      provider: 'v8',
      // text for the console, lcov for SonarQube Cloud (coverage/lcov.info)
      reporter: ['text', 'lcov'],
      include: ['apps/*/src/**/*.{ts,tsx}', 'packages/*/src/**/*.ts'],
      exclude: ['**/*.test.{ts,tsx}', '**/test/**', 'apps/api/src/generated/**'],
      thresholds: {
        // NFR-09: game engine coverage must stay >= 80%
        'apps/web/src/engine/**': { lines: 80, functions: 80, branches: 80, statements: 80 },
        'packages/shared/src/**': { lines: 80, functions: 80, branches: 80, statements: 80 },
      },
    },
  },
});
