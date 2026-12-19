import { describe, expect, it } from 'vitest';
import {
  BASE_UPGRADE_IDS,
  LATE_UPGRADE_IDS,
  UPGRADES,
  buyUpgrade,
  isUpgradeUnlocked,
  remainingBaseUpgradeTiers,
  newPlayerProgress,
  noUpgrades,
  nextUpgradeCost,
  upgradeEffects,
  upgradesCost,
  upgradeTiersOf,
  newSave,
  saveGameSchema,
  prestige,
  autoIncomePerSecond,
  checkSave,
  levelRewardsBetweenXp,
  type UpgradeTiers,
} from '../src/index.js';
const baseCap = (): UpgradeTiers => ({
  ...noUpgrades(),
  ...Object.fromEntries(BASE_UPGRADE_IDS.map((id) => [id, UPGRADES[id].maxTier])),
});
const snapshot = (upgrades: UpgradeTiers, xp = 1e24) => ({
  ...newSave(),
  xp,
  upgrades: Object.fromEntries(Object.entries(upgrades).filter(([, tier]) => tier > 0)),
  goldenEggs: levelRewardsBetweenXp(0, xp) - upgradesCost(upgrades),
});

describe('late-game upgrade branches (#538)', () => {
  it.each(LATE_UPGRADE_IDS)('%s stays locked until the last original tier is bought', (id) => {
    const locked = { ...baseCap(), offlineLimit: UPGRADES.offlineLimit.maxTier - 1 };
    const player = { ...newPlayerProgress(), goldenEggs: 1e15, upgrades: locked };
    Object.freeze(locked);
    Object.freeze(player);
    expect(remainingBaseUpgradeTiers(locked)).toBe(1);
    expect(isUpgradeUnlocked(locked, id)).toBe(false);
    expect(nextUpgradeCost(locked, id)).toBeNull();
    expect(buyUpgrade(player, id)).toBe(player);
    const unlocked = buyUpgrade(player, 'offlineLimit');
    expect(remainingBaseUpgradeTiers(unlocked.upgrades)).toBe(0);
    expect(isUpgradeUnlocked(unlocked.upgrades, id)).toBe(true);
    expect(nextUpgradeCost(unlocked.upgrades, id)).toBe(UPGRADES[id].baseCost);
    expect(locked.offlineLimit).toBe(UPGRADES.offlineLimit.maxTier - 1);
  });
  it.each(LATE_UPGRADE_IDS)(
    '%s enforces affordability/cap and charges each tier once without input mutation',
    (id) => {
      let player = {
        ...newPlayerProgress(),
        goldenEggs: UPGRADES[id].baseCost - 1,
        upgrades: baseCap(),
      };
      expect(buyUpgrade(player, id)).toBe(player);
      player = { ...player, goldenEggs: UPGRADES[id].baseCost * 2 ** (UPGRADES[id].maxTier + 1) };
      const before = structuredClone(player);
      Object.freeze(player.upgrades);
      Object.freeze(player);
      let bought = player;
      for (let tier = 1; tier <= UPGRADES[id].maxTier; tier++) {
        const next = buyUpgrade(bought, id);
        expect(next.upgrades[id]).toBe(tier);
        expect(bought.goldenEggs - next.goldenEggs).toBe(UPGRADES[id].baseCost * 2 ** (tier - 1));
        bought = next;
      }
      expect(player).toEqual(before);
      expect(nextUpgradeCost(bought.upgrades, id)).toBeNull();
      expect(buyUpgrade(bought, id)).toBe(bought);
      expect(upgradesCost(bought.upgrades) - upgradesCost(player.upgrades)).toBe(
        player.goldenEggs - bought.goldenEggs,
      );
    },
  );
  it('applies each branch only to its intended bounded stat', () => {
    const before = upgradeEffects(baseCap());
    for (const id of LATE_UPGRADE_IDS) {
      for (let tier = 1; tier <= UPGRADES[id].maxTier; tier++) {
        const after = upgradeEffects({ ...baseCap(), [id]: tier });
        const increase = tier * UPGRADES[id].perTier;
        const expected = structuredClone(before);
        if (id === 'lateManualCritMultiplier') expected.manual.critMultiplier += increase;
        else if (id === 'lateClickerCritMultiplier') expected.auto.critMultiplier += increase;
        else expected.comboCap += increase;
        expect(after).toEqual(expected);
      }
    }
  });
  it.each(LATE_UPGRADE_IDS)(
    '%s rejects illegal ownership and invalid tiers; tampered saves are flagged',
    (id) => {
      expect(() => upgradeEffects({ ...noUpgrades(), [id]: 1 })).toThrow(RangeError);
      expect(() => upgradesCost({ ...noUpgrades(), [id]: 1 })).toThrow(RangeError);
      expect(() => upgradeEffects({ ...baseCap(), [id]: UPGRADES[id].maxTier + 1 })).toThrow(
        RangeError,
      );
      expect(checkSave(newSave(), { ...newSave(), upgrades: { [id]: 1 } }, 15)).toContainEqual({
        kind: 'unreadable',
        claimed: 0,
        allowed: 0,
      });
    },
  );
  it('loads old version-1 saves as zero late tiers and retains new IDs in a JSON round trip', () => {
    const old = newSave();
    expect(saveGameSchema.parse(old)).toEqual(old);
    for (const id of LATE_UPGRADE_IDS) expect(upgradeTiersOf(old.upgrades)[id]).toBe(0);
    const save = snapshot({ ...baseCap(), lateClickerCritMultiplier: 2 });
    expect(saveGameSchema.parse(JSON.parse(JSON.stringify(save)))).toEqual(save);
    expect(checkSave(newSave(), save, 15)).toEqual([]);
    expect(checkSave(newSave(), { ...save, goldenEggs: save.goldenEggs + 1 }, 15)).toContainEqual({
      kind: 'golden-eggs',
      claimed: save.goldenEggs + 1,
      allowed: save.goldenEggs,
    });
  });
  it('retains bought late tiers through prestige and increases offline auto income with the shared effect', () => {
    const player = {
      ...newPlayerProgress(),
      xp: 1e12,
      upgrades: { ...baseCap(), lateClickerCritMultiplier: 1 },
    };
    const after = prestige(player, 6, 1e6);
    expect(after).not.toBe(player);
    expect(after.upgrades).toEqual(player.upgrades);
    const before = snapshot(baseCap());
    const save = snapshot(player.upgrades);
    const units = { ...save.units, clicker: [1, 0, 0, 0, 0] };
    expect(autoIncomePerSecond({ ...save, units })).toBeGreaterThan(
      autoIncomePerSecond({ ...before, units }),
    );
  });
});

it('keeps malformed imported ownership readable without granting locked benefits or mutating the input', () => {
  const raw = Object.freeze({ lateClickerCritMultiplier: 1 });
  const tiers = upgradeTiersOf(raw);
  expect(tiers.lateClickerCritMultiplier).toBe(0);
  expect(raw.lateClickerCritMultiplier).toBe(1);
  expect(autoIncomePerSecond({ ...newSave(), upgrades: raw })).toBe(0);
});

it('validates malformed locked tiers and unknown IDs instead of misreporting them as a valid lock', () => {
  expect(() => nextUpgradeCost({ ...noUpgrades(), lateComboCap: -1 }, 'lateComboCap')).toThrow(
    RangeError,
  );
  expect(() => nextUpgradeCost(noUpgrades(), '__proto__' as never)).toThrow(RangeError);
});
