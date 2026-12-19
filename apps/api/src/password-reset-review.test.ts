import bcrypt from 'bcryptjs';
import request from 'supertest';
import { expect, it, vi } from 'vitest';
import { newSave, PASSWORD_RULES, PASSWORD_RESET } from '@chicken-farm/shared';
import { createMemoryStore } from './memory-store.js';
import { createApp } from './app.js';
import { hashDeviceKey } from './accounts.js';

it('rejects an old-password login paused across successful recovery without issuing a cookie', async () => {
  const store = createMemoryStore();
  const oldHash = await bcrypt.hash('old-password', PASSWORD_RULES.bcryptCost);
  await store.createPasswordAccount(
    'old-device',
    { email: 'race@example.com', username: 'race', usernameKey: 'race', passwordHash: oldHash },
    newSave(),
    new Date(),
  );
  const lookup = store.findForLogin.bind(store);
  let release!: () => void;
  let entered!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const started = new Promise<void>((resolve) => {
    entered = resolve;
  });
  vi.spyOn(store, 'findForLogin').mockImplementation(async (name) => {
    const found = await lookup(name);
    entered();
    await gate;
    return found;
  });
  const app = createApp({ pingDatabase: async () => {}, store });
  const login = request(app)
    .post('/api/auth/login')
    .send({ login: 'race@example.com', password: 'old-password' })
    .then((response) => response);
  await started;
  try {
    await store.issuePasswordReset(
      'race@example.com',
      hashDeviceKey('token'),
      new Date(Date.now() + PASSWORD_RESET.ttlMs),
    );
    expect(
      await store.consumePasswordReset(
        hashDeviceKey('token'),
        await bcrypt.hash('new-password', PASSWORD_RULES.bcryptCost),
        new Date(),
      ),
    ).toBe(true);
  } finally {
    release();
  }
  const response = await login;
  expect(response.status).toBe(401);
  expect(response.headers['set-cookie']).toBeUndefined();
  expect(await store.findByDeviceKey('old-device')).toBeNull();
});

it('keeps the caller-owned password account unchanged during recovery', async () => {
  const store = createMemoryStore();
  const input = Object.freeze({
    email: 'immutable@example.com',
    username: 'immutable',
    usernameKey: 'immutable',
    passwordHash: 'old-hash',
  });
  await store.createPasswordAccount('key', input, newSave(), new Date());
  await store.issuePasswordReset(
    input.email,
    'token-hash',
    new Date(Date.now() + PASSWORD_RESET.ttlMs),
  );
  expect(await store.consumePasswordReset('token-hash', 'new-hash', new Date())).toBe(true);
  expect(input.passwordHash).toBe('old-hash');
  expect((await store.findForLogin({ email: input.email }))?.passwordHash).toBe('new-hash');
});
