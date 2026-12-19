import { describe, expect, it } from 'vitest';
import { withVerifiedTls } from './db.js';

const NEON = 'postgresql://user:secret@ep-example.eu-central-1.aws.neon.tech/neondb';

describe('withVerifiedTls', () => {
  it('asks for verify-full where the connection string says require', () => {
    expect(withVerifiedTls(`${NEON}?sslmode=require&channel_binding=require`)).toBe(
      `${NEON}?sslmode=verify-full&channel_binding=require`,
    );
    expect(withVerifiedTls(`${NEON}?connect_timeout=15&sslmode=require`)).toBe(
      `${NEON}?connect_timeout=15&sslmode=verify-full`,
    );
  });

  it('leaves the other parameters alone, also one that only ends like it', () => {
    const other = `${NEON}?channel_binding=require&notsslmode=require&sslmode=disable`;
    expect(withVerifiedTls(other)).toBe(other);
  });

  it('leaves a string without parameters as it is: the local database has no TLS', () => {
    const local = 'postgres://chicken:chicken@localhost:5432/chickenfarm';
    expect(withVerifiedTls(local)).toBe(local);
    expect(withVerifiedTls(`${local}?`)).toBe(`${local}?`);
  });

  it('never touches the part before the parameters, whatever the password is', () => {
    const odd = 'postgresql://user:sslmode=require@host/db?sslmode=require';
    expect(withVerifiedTls(odd)).toBe(
      'postgresql://user:sslmode=require@host/db?sslmode=verify-full',
    );
  });
});
