import { describe, expect, it } from 'vitest';
import { newSave, saveGameSchema, SAVE_SCHEMA_VERSION, type SaveGame } from '../src/save.ts';

function withChanges(changes: Record<string, unknown>): unknown {
  return { ...newSave(), ...changes };
}

describe('newSave (§1, §7.3)', () => {
  it('starts with one Level 1 chicken and nothing else', () => {
    const save = newSave();
    expect(save.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(save.units.chicken).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(save.units.clicker).toEqual([0, 0, 0, 0, 0]);
    expect(save.bought).toEqual({ chicken: 0, clicker: 0 });
    expect(save.runMaxLevel).toEqual({ chicken: 1, clicker: 0 });
    expect(save.eggs + save.xp + save.goldenEggs + save.prestigeCount).toBe(0);
    expect(save.feed).toEqual({ active: null, cooldownEndsAt: null });
    expect(save.settings).toEqual({ sound: true, music: true, hints: true });
  });

  it('passes its own schema', () => {
    expect(saveGameSchema.parse(newSave())).toEqual(newSave());
  });

  it('returns a new object every time', () => {
    const first = newSave();
    const second = newSave();
    expect(first).not.toBe(second);
    expect(first.units.chicken).not.toBe(second.units.chicken);
  });
});

describe('saveGameSchema (§6.2, §7.3)', () => {
  it('survives a JSON round trip, as when it is stored in jsonb', () => {
    const save: SaveGame = {
      ...newSave(),
      eggs: 1.5e21,
      xp: 3.2e24,
      upgrades: { 'auto-merge-chicken': 1, 'offline-limit': 8 },
      feed: {
        active: { id: 'mystery', seed: 4_294_967_295, endsAt: 1_792_610_014_000 },
        cooldownEndsAt: null,
      },
      achievements: ['first-cluck'],
      hintsShown: ['merge'],
    };
    expect(saveGameSchema.parse(JSON.parse(JSON.stringify(save)))).toEqual(save);
  });

  it('accepts a well-formed save that breaks the game rules, so the server can flag it instead', () => {
    const units = { chicken: [60, 0, 0, 0, 0, 0, 0, 0, 0, 0], clicker: [0, 0, 0, 0, 0] };
    expect(saveGameSchema.safeParse(withChanges({ units, eggs: 1e300 })).success).toBe(true);
  });

  it('drops fields it does not know', () => {
    expect(saveGameSchema.parse(withChanges({ cheat: true }))).not.toHaveProperty('cheat');
  });

  const invalid: [string, Record<string, unknown>][] = [
    ['another schema version', { schemaVersion: 2 }],
    ['negative eggs', { eggs: -1 }],
    ['infinite XP', { xp: Infinity }],
    ['a fractional counter', { merges: 1.5 }],
    ['the wrong number of chicken levels', { units: { chicken: [1], clicker: [0, 0, 0, 0, 0] } }],
    ['a chicken level above 10', { maxChickenLevel: 11 }],
    ['no chicken level reached', { runMaxLevel: { chicken: 0, clicker: 0 } }],
    [
      'an unknown feed',
      { feed: { active: { id: 'cake', seed: 1, endsAt: 0 }, cooldownEndsAt: null } },
    ],
    ['an upgrade at tier 0', { upgrades: { 'crit-chance': 0 } }],
    ['an empty achievement id', { achievements: [''] }],
    ['a missing settings group', { settings: undefined }],
  ];

  for (const [name, changes] of invalid) {
    it(`rejects ${name}`, () => {
      expect(saveGameSchema.safeParse(withChanges(changes)).success).toBe(false);
    });
  }
});
