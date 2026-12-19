import { describe, expect, it } from 'vitest';
import { PROFANITY } from '../src/data/profanity.ts';
import {
  containsProfanity,
  isUsernameAllowed,
  normalizeEmail,
  usernameKey,
} from '../src/username.ts';

describe('usernames (§6.1)', () => {
  it.each(['abc', 'Ozan_1', 'a_b_c_d_e_f_g_h1', 'ABC'])('allows %s', (name) => {
    expect(isUsernameAllowed(name)).toBe(true);
  });

  it.each([
    ['ab', 'too short'],
    ['a'.repeat(17), 'too long'],
    ['özan', 'a Turkish letter'],
    ['ozan bey', 'a space'],
    ['ozan-1', 'a dash'],
    ['', 'empty'],
  ])('refuses %s (%s)', (name) => {
    expect(isUsernameAllowed(name)).toBe(false);
  });

  it('compares names ignoring case', () => {
    expect(usernameKey('Ozan')).toBe(usernameKey('ozan'));
    expect(usernameKey('OZAN_1')).toBe('ozan_1');
  });

  it('refuses a name with a word of the profanity list, in any case and inside other letters', () => {
    expect(containsProfanity('xxShItxx')).toBe(true);
    expect(isUsernameAllowed('Orospu_1')).toBe(false);
    expect(isUsernameAllowed('chickenlover')).toBe(true);
  });

  it('has a profanity list of lower-case a–z words that the username rule could contain', () => {
    expect(PROFANITY.length).toBeGreaterThan(10);
    for (const word of PROFANITY) expect(word).toMatch(/^[a-z]+$/);
  });
});

describe('emails', () => {
  it('are compared in lower case without surrounding spaces', () => {
    expect(normalizeEmail('  Ozan@Example.COM ')).toBe('ozan@example.com');
  });
});
