import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'balance-sim',
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
