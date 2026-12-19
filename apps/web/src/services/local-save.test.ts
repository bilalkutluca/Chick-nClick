import { beforeEach, describe, expect, it } from 'vitest';
import { newSave } from '@chicken-farm/shared';
import {
  LOCAL_SAVE_KEY,
  clearLocalSave,
  loadLocalSave,
  writeLocalSave,
  type LocalSave,
} from './local-save';

const local: LocalSave = {
  save: { ...newSave(), eggs: 42, xp: 1_234 },
  playedMs: 90_000,
  firstPrestigeAfterMs: null,
  cloud: { version: 7, dirty: false, userId: 'user-1' },
};

/** A Storage whose every call throws, like a browser that blocks storage. */
const blocked = new Proxy({} as Storage, {
  get: () => () => {
    throw new DOMException('blocked', 'SecurityError');
  },
});

describe('local save (PBI-09 AC 3)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('stores the save and loads it back', () => {
    expect(writeLocalSave(localStorage, local)).toBe(true);
    expect(loadLocalSave(localStorage)).toEqual(local);
  });

  it('loads nothing when nothing is stored, or after clearing', () => {
    expect(loadLocalSave(localStorage)).toBeNull();
    writeLocalSave(localStorage, local);
    clearLocalSave(localStorage);
    expect(loadLocalSave(localStorage)).toBeNull();
  });

  it.each([
    ['broken JSON', '{"save":'],
    ['not an object', '42'],
    [
      'a save that breaks the schema',
      JSON.stringify({ ...local, save: { ...local.save, eggs: -1 } }),
    ],
    ['a negative time played', JSON.stringify({ ...local, playedMs: -1 })],
    ['a broken first-prestige time', JSON.stringify({ ...local, firstPrestigeAfterMs: 'soon' })],
    ['a cloud mark that is not an object', JSON.stringify({ ...local, cloud: 3 })],
    [
      'a cloud mark with a broken version',
      JSON.stringify({ ...local, cloud: { ...local.cloud, version: -1 } }),
    ],
    [
      'a cloud mark without the dirty flag',
      JSON.stringify({ ...local, cloud: { version: 1, userId: null } }),
    ],
    [
      'a cloud mark with a broken user',
      JSON.stringify({ ...local, cloud: { ...local.cloud, userId: 5 } }),
    ],
  ])('starts a new game instead of loading %s', (_, raw) => {
    localStorage.setItem(LOCAL_SAVE_KEY, raw);
    expect(loadLocalSave(localStorage)).toBeNull();
  });

  it('counts a copy stored before the server was involved as never sent (ADR 0003)', () => {
    const { save, playedMs, firstPrestigeAfterMs } = local;
    localStorage.setItem(LOCAL_SAVE_KEY, JSON.stringify({ save, playedMs, firstPrestigeAfterMs }));
    expect(loadLocalSave(localStorage)?.cloud).toEqual({
      version: null,
      dirty: true,
      userId: null,
    });
  });

  it('writes a copy without a mark as never sent', () => {
    const { save, playedMs, firstPrestigeAfterMs } = local;
    writeLocalSave(localStorage, { save, playedMs, firstPrestigeAfterMs });
    expect(loadLocalSave(localStorage)?.cloud).toEqual({
      version: null,
      dirty: true,
      userId: null,
    });
  });

  it('keeps the game going when the browser blocks storage', () => {
    expect(loadLocalSave(blocked)).toBeNull();
    expect(writeLocalSave(blocked, local)).toBe(false);
    expect(() => clearLocalSave(blocked)).not.toThrow();
  });
});
