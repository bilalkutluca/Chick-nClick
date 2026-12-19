// settleOffline must never stop a player from opening the game, even if the shared rule throws (review of #448).
// No save that passes the schema makes it throw today; the guard keeps it that way when the rules change.
import { newSave } from '@chicken-farm/shared';
import { describe, expect, it, vi } from 'vitest';
import { settleOffline } from './offline.js';

vi.mock('@chicken-farm/shared', async (original) => ({
  ...(await original<typeof import('@chicken-farm/shared')>()),
  applyOfflineEarnings: () => {
    throw new RangeError('a rule the save breaks');
  },
}));

describe('settleOffline', () => {
  it('logs and earns nothing when the rule throws', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const save = newSave();
    expect(settleOffline({ version: 1, savedAt: new Date(0), save }, new Date(1000))).toEqual({
      save,
      summary: null,
    });
    expect(error).toHaveBeenCalledOnce();
  });
});
