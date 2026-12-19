import { createMemoryStore } from './memory-store.js';
import { cloudSaveContract } from './test/cloud-save-contract.js';
import { newSave } from '@chicken-farm/shared';
import { expect, it } from 'vitest';

cloudSaveContract(createMemoryStore(), []);

it('keeps stored saves independent of the caller and the returned response', async () => {
  const store = createMemoryStore();
  const now = new Date();
  const account = await store.createGuest('key', newSave(), now);
  const session = await store.startSession(account.id, 'session', now);
  const save = { ...newSave(), eggs: 42 };
  const result = await store.writeSave(account.id, 'session', session.version, save, now);
  expect(typeof result).toBe('object');
  if (typeof result === 'string') throw new Error(result);
  save.eggs = 999;
  result.save.eggs = 777;
  expect((await store.startSession(account.id, 'next', now)).save.eggs).toBe(42);
});
