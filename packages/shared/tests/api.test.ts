import { describe, expect, it } from 'vitest';
import {
  API_ERROR_CODES,
  linkRequestSchema,
  putSaveRequestSchema,
  registerRequestSchema,
  usernameSchema,
} from '../src/api.ts';
import { newSave } from '../src/save.ts';

describe('usernames (§6.1)', () => {
  it.each(['Ozan', 'farm_42', 'abc', 'a'.repeat(16)])('accepts %s', (name) => {
    expect(usernameSchema.safeParse(name).success).toBe(true);
  });

  it.each(['ab', 'a'.repeat(17), 'çiftçi', 'Işık', 'two words', 'farm-42', ''])(
    'rejects %s',
    (name) => {
      expect(usernameSchema.safeParse(name).success).toBe(false);
    },
  );
});

describe('account requests (§6.1)', () => {
  const account = { email: 'farmer@example.com', username: 'farmer', password: 'cluck-cluck' };

  it('registers with an email, a username and a password of at least 8 characters', () => {
    expect(registerRequestSchema.safeParse(account).success).toBe(true);
    expect(registerRequestSchema.safeParse({ ...account, password: 'short' }).success).toBe(false);
    expect(registerRequestSchema.safeParse({ ...account, email: 'farmer' }).success).toBe(false);
  });

  it('links a guest with a password or with Google', () => {
    expect(linkRequestSchema.parse({ method: 'password', ...account }).method).toBe('password');
    expect(
      linkRequestSchema.safeParse({ method: 'google', idToken: 'token', username: 'farmer' })
        .success,
    ).toBe(true);
    expect(linkRequestSchema.safeParse({ method: 'google', username: 'farmer' }).success).toBe(
      false,
    );
    expect(linkRequestSchema.safeParse(account).success).toBe(false);
  });

  it('answers a link conflict with the save to keep', () => {
    const google = { method: 'google', idToken: 'token', username: 'farmer' };
    expect(linkRequestSchema.safeParse({ ...google, keep: 'existing' }).success).toBe(true);
    expect(linkRequestSchema.safeParse({ ...google, keep: 'both' }).success).toBe(false);
  });
});

describe('PUT /save body (§6.2)', () => {
  it('accepts the first save of a new account at version 0', () => {
    const body = { sessionId: 'session', baseVersion: 0, save: newSave() };
    expect(putSaveRequestSchema.parse(body)).toEqual(body);
  });

  it.each([
    ['a negative version', { baseVersion: -1 }],
    ['a fractional version', { baseVersion: 1.5 }],
    ['no session', { sessionId: '' }],
    ['an invalid save', { save: { ...newSave(), eggs: -1 } }],
  ])('rejects %s', (_, changes) => {
    const body = { sessionId: 'session', baseVersion: 3, save: newSave(), ...changes };
    expect(putSaveRequestSchema.safeParse(body).success).toBe(false);
  });
});

describe('error codes', () => {
  it('covers the cases agreed in #145, each once', () => {
    expect(new Set(API_ERROR_CODES).size).toBe(API_ERROR_CODES.length);
    expect(API_ERROR_CODES).toEqual(
      expect.arrayContaining([
        'STALE_VERSION',
        'SESSION_REPLACED',
        'LINK_CONFLICT',
        'GUEST_NOT_ALLOWED',
      ]),
    );
  });
});
