import { expect, it } from 'vitest';
import {
  COSMETICS,
  COSMETIC_IDS,
  COSMETIC_OWNED,
  COSMETIC_EQUIPPED,
  cosmeticKey,
  cosmeticsOf,
  UPGRADE_IDS,
  UPGRADES,
  buyCosmetic,
  equipCosmetic,
  cosmeticsCost,
  cosmeticsUnlocked,
  equippedCosmetic,
  remainingCosmeticUpgradeTiers,
  isSavedCosmeticsValid,
  newSave,
  saveGameSchema,
  checkSave,
  goldenEggCeiling,
  autoIncomePerSecond,
  maxEggsPerSecond,
  type SaveGame,
} from '../src/index.js';
const complete = (): SaveGame => ({
  ...newSave(),
  xp: 1e24,
  upgrades: Object.fromEntries(UPGRADE_IDS.map((id) => [id, UPGRADES[id].maxTier])),
});
it('loads old v1 saves as an empty collection without changing their document shape', () => {
  const old = newSave();
  expect(saveGameSchema.parse(old)).toEqual(old);
  expect(cosmeticsOf(old)).toEqual({ owned: [], equipped: null });
  expect(cosmeticsCost(old)).toBe(0);
  expect(isSavedCosmeticsValid(old)).toBe(true);
  expect(remainingCosmeticUpgradeTiers(old)).toBe(168);
});
it('requires the last tier of every gameplay upgrade, including late branches', () => {
  for (const id of UPGRADE_IDS) {
    const locked = {
      ...complete(),
      goldenEggs: 1e15,
      upgrades: { ...complete().upgrades, [id]: UPGRADES[id].maxTier - 1 },
    };
    expect(remainingCosmeticUpgradeTiers(locked)).toBe(1);
    expect(cosmeticsUnlocked(locked)).toBe(false);
    expect(buyCosmetic(locked, 'meadow')).toBe(locked);
  }
  expect(cosmeticsUnlocked(complete())).toBe(true);
});
it.each(COSMETIC_IDS)(
  '%s charges exactly once and equips/unequips without mutating frozen inputs',
  (id) => {
    const short = { ...complete(), goldenEggs: COSMETICS[id].price - 1 };
    expect(buyCosmetic(short, id)).toBe(short);
    const original = { ...complete(), goldenEggs: COSMETICS[id].price };
    Object.freeze(original.upgrades);
    Object.freeze(original);
    const bought = buyCosmetic(original, id);
    expect(bought.goldenEggs).toBe(0);
    expect(cosmeticsOf(bought)).toEqual({ owned: [id], equipped: null });
    expect(buyCosmetic(bought, id)).toBe(bought);
    Object.freeze(bought.upgrades);
    Object.freeze(bought);
    const equipped = equipCosmetic(bought, id);
    expect(equippedCosmetic(equipped)).toBe(id);
    expect(equipCosmetic(equipped, id)).toBe(equipped);
    expect(cosmeticsOf(equipCosmetic(equipped, null))).toEqual({ owned: [id], equipped: null });
    expect(equipped.goldenEggs).toBe(0);
    expect(original.upgrades[cosmeticKey(id)]).toBeUndefined();
    expect(cosmeticsOf(bought).equipped).toBeNull();
    expect(saveGameSchema.parse(JSON.parse(JSON.stringify(equipped)))).toEqual(equipped);
  },
);
it('rejects unknown IDs and unowned equips without charging', () => {
  const save = { ...complete(), goldenEggs: 1e15 };
  for (const id of ['unknown', '__proto__', 'constructor']) {
    expect(buyCosmetic(save, id)).toBe(save);
    expect(equipCosmetic(save, id)).toBe(save);
  }
  expect(equipCosmetic(save, 'meadow')).toBe(save);
  expect(equipCosmetic(save, null)).toBe(save);
});
it('switches equipped items exclusively and never changes production or gameplay tiers', () => {
  const base = complete();
  const funded = { ...base, goldenEggs: goldenEggCeiling(base) };
  const bought = COSMETIC_IDS.reduce((save, id) => buyCosmetic(save, id), funded);
  const equipped = equipCosmetic(equipCosmetic(bought, 'meadow'), 'royal');
  expect(cosmeticsOf(equipped).equipped).toBe('royal');
  expect(equipped.upgrades[cosmeticKey('meadow')]).toBe(COSMETIC_OWNED);
  expect(equipped.upgrades[cosmeticKey('royal')]).toBe(COSMETIC_EQUIPPED);
  for (const id of UPGRADE_IDS) expect(equipped.upgrades[id]).toBe(funded.upgrades[id]);
  expect(autoIncomePerSecond(equipped)).toBe(autoIncomePerSecond(funded));
  expect(maxEggsPerSecond(equipped)).toBe(maxEggsPerSecond(funded));
  expect(cosmeticsCost(equipped)).toBe(
    COSMETIC_IDS.reduce((sum, id) => sum + COSMETICS[id].price, 0),
  );
  expect(equipped.goldenEggs).toBe(goldenEggCeiling(equipped));
  expect(checkSave(newSave(), equipped, 15)).toEqual([]);
  expect(
    checkSave(newSave(), { ...equipped, goldenEggs: equipped.goldenEggs + 1 }, 15).map(
      (f) => f.kind,
    ),
  ).toContain('golden-eggs');
});
it.each([
  { 'cosmetic:unknown': 1 },
  { 'cosmetic:meadow': 3 },
  { 'cosmetic:meadow': 2, 'cosmetic:royal': 2 },
])('flags unknown/invalid ownership markers or multiple equips: %j', (markers) => {
  const save = { ...complete(), upgrades: { ...complete().upgrades, ...markers } };
  expect(isSavedCosmeticsValid(save)).toBe(false);
  expect(equippedCosmetic(save)).toBeNull();
  expect(checkSave(newSave(), save, 15).map((f) => f.kind)).toContain('unreadable');
  expect(buyCosmetic(save, 'twilight')).toBe(save);
  expect(equipCosmetic(save, 'meadow')).toBe(save);
});
it('does not apply locked entitlements and invalid markers cannot inflate spending', () => {
  const illegal = { ...newSave(), upgrades: { 'cosmetic:meadow': 2 } };
  expect(isSavedCosmeticsValid(illegal)).toBe(false);
  expect(equippedCosmetic(illegal)).toBeNull();
  expect(
    cosmeticsCost({
      ...complete(),
      upgrades: { ...complete().upgrades, 'cosmetic:meadow': 3, 'cosmetic:unknown': 99 },
    }),
  ).toBe(0);
});
