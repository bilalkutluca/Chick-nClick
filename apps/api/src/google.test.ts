// The Google ID token check (google.ts) with keys of the test instead of Google's: what it accepts and refuses.
import { createLocalJWKSet, errors, exportJWK, generateKeyPair, SignJWT, type JWK } from 'jose';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createGoogleVerifier,
  GoogleUnavailableError,
  googleNotConfigured,
  type GoogleVerifier,
} from './google.js';

type Key = Awaited<ReturnType<typeof generateKeyPair>>['privateKey'];

const CLIENT_ID = 'game-client.apps.googleusercontent.com';
let sign: (
  claims: Record<string, unknown>,
  key?: Key,
  expires?: string | number,
) => Promise<string>;
let verify: GoogleVerifier;
let otherKey: Key;

beforeAll(async () => {
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  otherKey = (await generateKeyPair('RS256')).privateKey;
  const jwk: JWK = { ...(await exportJWK(publicKey)), kid: 'test', alg: 'RS256' };
  verify = createGoogleVerifier(CLIENT_ID, createLocalJWKSet({ keys: [jwk] }));
  sign = (claims, key = privateKey, expires = '1h') =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: 'RS256', kid: 'test' })
      .setIssuedAt()
      .setExpirationTime(expires)
      .sign(key);
});

const VALID = { iss: 'https://accounts.google.com', aud: CLIENT_ID, sub: '1234567890' };

const b64 = (part: object) => Buffer.from(JSON.stringify(part)).toString('base64url');
const NOW = () => Math.floor(Date.now() / 1000);

describe('the Google ID token check', () => {
  it('returns the Google account ID of a token Google issued for this game', async () => {
    expect(await verify(await sign(VALID))).toBe('1234567890');
    expect(await verify(await sign({ ...VALID, iss: 'accounts.google.com' }))).toBe('1234567890');
  });

  it.each([
    ['another OAuth client', { aud: 'other-client.apps.googleusercontent.com' }],
    ['another issuer', { iss: 'https://evil.example.com' }],
    ['no account ID', { sub: undefined }],
    ['an empty account ID', { sub: '' }],
  ])('refuses a token for %s', async (_name, change) => {
    expect(await verify(await sign({ ...VALID, ...change }))).toBeNull();
  });

  it('refuses a token signed with another key, an expired one, and text that is no token', async () => {
    expect(await verify(await sign(VALID, otherKey))).toBeNull();
    const expired = await sign(VALID, undefined, Math.floor(Date.now() / 1000) - 60);
    expect(await verify(expired)).toBeNull();
    expect(await verify('not-a-token')).toBeNull();
  });

  it('returns only the account ID, also when the token carries the email and name', async () => {
    const withProfile = await sign({ ...VALID, email: 'hen@gmail.com', name: 'Hen', picture: 'x' });
    expect(await verify(withProfile)).toBe('1234567890');
  });

  it.each([
    [
      'an unsigned token (alg none)',
      () => `${b64({ alg: 'none' })}.${b64({ ...VALID, exp: NOW() + 60 })}.`,
    ],
    [
      'an HS256 token',
      () => `${b64({ alg: 'HS256', kid: 'test' })}.${b64({ ...VALID, exp: NOW() + 60 })}.c2ln`,
    ],
    [
      'an unknown key id',
      () => `${b64({ alg: 'RS256', kid: 'other' })}.${b64({ ...VALID, exp: NOW() + 60 })}.c2ln`,
    ],
    [
      'an extension jose does not support (crit)',
      () => `${b64({ alg: 'RS256', kid: 'test', crit: ['x'], x: 1 })}.${b64(VALID)}.c2ln`,
    ],
  ])('refuses %s as an invalid token, not as Google being down', async (_name, token) => {
    expect(await verify(token())).toBeNull();
  });

  it('refuses a token without an expiry', async () => {
    const { privateKey, publicKey } = await generateKeyPair('RS256');
    const jwk: JWK = { ...(await exportJWK(publicKey)), kid: 'k2', alg: 'RS256' };
    const check = createGoogleVerifier(CLIENT_ID, createLocalJWKSet({ keys: [jwk] }));
    const noExpiry = await new SignJWT(VALID)
      .setProtectedHeader({ alg: 'RS256', kid: 'k2' })
      .setIssuedAt()
      .sign(privateKey);
    expect(await check(noExpiry)).toBeNull();
  });

  it("rejects with GoogleUnavailableError when Google's keys cannot be fetched, not as a wrong token", async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const failure of [new Error('fetch failed: ECONNRESET'), new errors.JWKSTimeout()]) {
      const unreachable = createGoogleVerifier(CLIENT_ID, () => Promise.reject(failure));
      await expect(unreachable(await sign(VALID))).rejects.toBeInstanceOf(GoogleUnavailableError);
    }
    error.mockRestore();
  });

  it('rejects with GoogleUnavailableError when GOOGLE_CLIENT_ID is not set', async () => {
    await expect(googleNotConfigured(await sign(VALID))).rejects.toBeInstanceOf(
      GoogleUnavailableError,
    );
  });
});
