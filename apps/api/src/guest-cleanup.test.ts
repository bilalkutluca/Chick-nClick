// The guest cleanup (§6.1-6) against the memory store.
import { newSave } from '@chicken-farm/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GUEST_CLEANUP_INTERVAL_MS, runGuestCleanup, startGuestCleanup } from './guest-cleanup.js';
import { createMemoryStore } from './memory-store.js';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-11-19T12:00:00Z');
const ago = (days: number, ms = 0) => new Date(NOW.getTime() - days * DAY - ms);

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('guest cleanup (PBI-28, §6.1-6)', () => {
  it('deletes guests unseen for more than 90 days and keeps the rest', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const store = createMemoryStore();
    const old = await store.createGuest('k1', newSave(), ago(91));
    const boundary = await store.createGuest('k2', newSave(), ago(90));
    const opened = await store.createGuest('k3', newSave(), ago(200));
    await store.startSession(opened.id, 's', ago(10));
    const permanent = await store.createPasswordAccount(
      'k4',
      { email: 'p@example.com', username: 'Hen', usernameKey: 'hen', passwordHash: 'h' },
      newSave(),
      ago(400),
    );
    expect(await runGuestCleanup(store, NOW)).toBe(1);
    expect(await store.findByDeviceKey('k1')).toBeNull();
    for (const key of ['k2', 'k3', 'k4']) expect(await store.findByDeviceKey(key)).not.toBeNull();
    expect((await store.findByDeviceKey('k2'))?.id).toBe(boundary.id);
    expect(typeof permanent).not.toBe('string');
    expect(old.guest).toBe(true);
  });

  it('runs at start and then every 6 hours, and logs a failed run instead of crashing', async () => {
    vi.useFakeTimers();
    const store = createMemoryStore();
    const deleteStaleGuests = vi
      .spyOn(store, 'deleteStaleGuests')
      .mockRejectedValueOnce(new Error('db down'));
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const stop = startGuestCleanup(store, () => NOW);
    expect(deleteStaleGuests).toHaveBeenCalledTimes(1);
    expect(deleteStaleGuests).toHaveBeenCalledWith(new Date(NOW.getTime() - 90 * DAY));
    await vi.advanceTimersByTimeAsync(GUEST_CLEANUP_INTERVAL_MS);
    expect(deleteStaleGuests).toHaveBeenCalledTimes(2);
    expect(error).toHaveBeenCalledWith('Guest cleanup failed:', expect.any(Error));
    stop();
    await vi.advanceTimersByTimeAsync(GUEST_CLEANUP_INTERVAL_MS);
    expect(deleteStaleGuests).toHaveBeenCalledTimes(2);
  });
});
