import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores([
    '**/dist/',
    '**/coverage/',
    '**/playwright-report/',
    '**/test-results/',
    // The Prisma client, generated on `npm install`
    'apps/api/src/generated/',
  ]),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    extends: [reactHooks.configs.flat.recommended],
  },
  {
    // PBI-10: every amount on screen goes through the shared formatter (1.2K … Dc), never the browser's
    files: ['apps/web/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          property: 'toLocaleString',
          message:
            'Show amounts with formatAmount or formatMultiplier from @chicken-farm/shared (GDD §1, PBI-10).',
        },
        {
          object: 'Intl',
          property: 'NumberFormat',
          message:
            'Show amounts with formatAmount or formatMultiplier from @chicken-farm/shared (GDD §1, PBI-10).',
        },
      ],
    },
  },
  {
    files: ['apps/api/**/*.ts', 'scripts/**/*.{js,mjs}', '**/*.config.{js,ts}'],
    languageOptions: { globals: globals.node },
  },
  {
    // Architecture rules from CLAUDE.md: the engine, the shared formulas and the balance simulation are pure,
    // deterministic TypeScript
    files: [
      'apps/web/src/engine/**/*.ts',
      'packages/shared/src/**/*.ts',
      'packages/balance-sim/src/**/*.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['react', 'react-*', 'zustand'],
              message: 'Game logic must not use React or the store.',
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.object.name='Math'][callee.property.name='random']",
          message: 'Pass an rng: () => number into game logic instead of calling Math.random().',
        },
        {
          selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
          message: 'Pass `now` into game logic instead of calling Date.now().',
        },
      ],
    },
  },
  prettier,
);
