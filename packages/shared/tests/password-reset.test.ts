import { expect, it } from 'vitest';
import { isResetUnexpired, passwordByteLength, passwordResetConfirmSchema } from '../src/index.js';
it('enforces exact expiry with finite clocks', () => {
  expect(isResetUnexpired(2, 1)).toBe(true);
  expect(isResetUnexpired(2, 2)).toBe(false);
  expect(isResetUnexpired(2, 3)).toBe(false);
  expect(isResetUnexpired(Infinity, 0)).toBe(false);
  expect(isResetUnexpired(2, NaN)).toBe(false);
});
it('counts UTF-8 bytes for bcrypt including lone surrogates', () => {
  expect(passwordByteLength('aé€😀')).toBe(10);
  expect(passwordByteLength('\uD800')).toBe(3);
  expect(
    passwordResetConfirmSchema.safeParse({ token: 'x', password: '😀'.repeat(18) }).success,
  ).toBe(true);
  expect(
    passwordResetConfirmSchema.safeParse({ token: 'x', password: '😀'.repeat(19) }).success,
  ).toBe(false);
});
