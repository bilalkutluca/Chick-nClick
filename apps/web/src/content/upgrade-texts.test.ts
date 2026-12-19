import { describe, expect, it } from 'vitest';
import {
  UPGRADE_IDS,
  UPGRADES,
  noUpgrades,
  upgradeEffects,
  type UpgradeTiers,
} from '@chicken-farm/shared';
import { AREA_NAMES, UPGRADE_TEXTS } from './upgrade-texts';

const shownWith = (tiers: UpgradeTiers) => {
  const effects = upgradeEffects(tiers);
  return Object.fromEntries(UPGRADE_IDS.map((id) => [id, UPGRADE_TEXTS[id].value(effects)]));
};

describe('upgrade texts', () => {
  it('names every upgrade once and every area', () => {
    const names = UPGRADE_IDS.map((id) => UPGRADE_TEXTS[id].name);
    expect(new Set(names).size).toBe(UPGRADE_IDS.length);
    for (const id of UPGRADE_IDS) expect(AREA_NAMES[UPGRADES[id].area]).toBeTruthy();
  });

  it('shows the start values of a new player', () => {
    expect(shownWith(noUpgrades())).toEqual({
      manualCritChance: '5%',
      manualCritMultiplier: '×3',
      manualDoubleChance: '2%',
      comboCap: '×2',
      clickerInterval: '10 s',
      clickerCritChance: '5%',
      clickerCritMultiplier: '×3',
      clickerDoubleChance: '2%',
      chickenDoubleBuy: '0%',
      clickerDoubleBuy: '0%',
      chickenDiscount: '0%',
      clickerDiscount: '0%',
      chickenDoubleMerge: '0%',
      clickerDoubleMerge: '0%',
      chickenAutoMerge: 'Off',
      clickerAutoMerge: 'Off',
      offlineLimit: '4 h',
      lateManualCritMultiplier: '×3',
      lateClickerCritMultiplier: '×3',
      lateComboCap: '×2',
    });
  });

  it('shows the values at the cap', () => {
    const capped = Object.fromEntries(
      UPGRADE_IDS.map((id) => [id, UPGRADES[id].maxTier]),
    ) as unknown as UpgradeTiers;
    expect(shownWith(capped)).toMatchObject({
      manualCritChance: '15%',
      manualCritMultiplier: '×11',
      manualDoubleChance: '12%',
      comboCap: '×3.6',
      clickerInterval: '5 s',
      chickenDoubleBuy: '20%',
      chickenDiscount: '20%',
      chickenDoubleMerge: '10%',
      chickenAutoMerge: 'On',
      offlineLimit: '12 h',
    });
  });
});
