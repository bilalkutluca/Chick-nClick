// Visual-only entitlements in the existing upgrades dictionary. Old clients preserve unknown IDs.
import type { SaveGame } from './save.js';
import { UPGRADE_IDS, UPGRADES } from './data/upgrades.js';

export const COSMETICS = {
  meadow: { price: 68_719_476_736 },
  twilight: { price: 274_877_906_944 },
  royal: { price: 1_099_511_627_776 },
} as const;
export type CosmeticId = keyof typeof COSMETICS;
export const COSMETIC_IDS = Object.keys(COSMETICS) as CosmeticId[];
export const COSMETIC_PREFIX = 'cosmetic:';
export const COSMETIC_OWNED = 1;
export const COSMETIC_EQUIPPED = 2;
export const cosmeticKey = (id: string): string => `${COSMETIC_PREFIX}${id}`;
export function isCosmeticId(id: string): id is CosmeticId {
  return Object.hasOwn(COSMETICS, id);
}
export function cosmeticsOf(save: SaveGame): { owned: CosmeticId[]; equipped: CosmeticId | null } {
  const owned = COSMETIC_IDS.filter((id) =>
    [COSMETIC_OWNED, COSMETIC_EQUIPPED].includes(save.upgrades[cosmeticKey(id)] ?? 0),
  );
  const equipped = owned.find((id) => save.upgrades[cosmeticKey(id)] === COSMETIC_EQUIPPED) ?? null;
  return { owned, equipped };
}
/** The entire gameplay tree, including the late branches, is the prerequisite. */
export function remainingCosmeticUpgradeTiers(save: SaveGame): number {
  return UPGRADE_IDS.reduce(
    (sum, id) => sum + Math.max(0, UPGRADES[id].maxTier - (save.upgrades[id] ?? 0)),
    0,
  );
}
export function cosmeticsUnlocked(save: SaveGame): boolean {
  return UPGRADE_IDS.every((id) => save.upgrades[id] === UPGRADES[id].maxTier);
}
export function isSavedCosmeticsValid(save: SaveGame): boolean {
  let equipped = 0;
  const entries = Object.entries(save.upgrades).filter(([key]) => key.startsWith(COSMETIC_PREFIX));
  for (const [key, value] of entries) {
    if (
      !isCosmeticId(key.slice(COSMETIC_PREFIX.length)) ||
      ![COSMETIC_OWNED, COSMETIC_EQUIPPED].includes(value)
    )
      return false;
    if (value === COSMETIC_EQUIPPED) equipped++;
  }
  return equipped <= 1 && (entries.length === 0 || cosmeticsUnlocked(save));
}
export function equippedCosmetic(save: SaveGame): CosmeticId | null {
  return isSavedCosmeticsValid(save) ? cosmeticsOf(save).equipped : null;
}
/** Known entitlements count once, whether owned or equipped; arbitrary values cannot inflate spending. */
export function cosmeticsCost(save: SaveGame): number {
  return cosmeticsOf(save).owned.reduce((sum, id) => sum + COSMETICS[id].price, 0);
}
export function buyCosmetic(save: SaveGame, id: string): SaveGame {
  if (!isCosmeticId(id) || !isSavedCosmeticsValid(save) || !cosmeticsUnlocked(save)) return save;
  if (cosmeticsOf(save).owned.includes(id) || !(COSMETICS[id].price <= save.goldenEggs))
    return save;
  return {
    ...save,
    goldenEggs: save.goldenEggs - COSMETICS[id].price,
    upgrades: { ...save.upgrades, [cosmeticKey(id)]: COSMETIC_OWNED },
  };
}
export function equipCosmetic(save: SaveGame, id: string | null): SaveGame {
  if (
    !isSavedCosmeticsValid(save) ||
    (id !== null && (!isCosmeticId(id) || !cosmeticsOf(save).owned.includes(id)))
  )
    return save;
  if (cosmeticsOf(save).equipped === id) return save;
  const upgrades = { ...save.upgrades };
  for (const owned of cosmeticsOf(save).owned)
    upgrades[cosmeticKey(owned)] = owned === id ? COSMETIC_EQUIPPED : COSMETIC_OWNED;
  return { ...save, upgrades };
}
