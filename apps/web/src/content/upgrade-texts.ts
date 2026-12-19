// In-game words for the 17 permanent upgrades (GDD §4.1; the game is in English). Only names and how a value is
// shown live here: every number comes from upgradeEffects in packages/shared.

import {
  BASE_STATS,
  formatMultiplier,
  offlineTimeLimitSeconds,
  type UpgradeArea,
  type UpgradeEffects,
  type UpgradeId,
} from '@chicken-farm/shared';

/** Area headings in the order of the design doc */
export const AREA_NAMES: Readonly<Record<UpgradeArea, string>> = {
  manual: 'Manual clicks',
  clicker: 'Auto-clickers',
  buying: 'Buying',
  merging: 'Merging',
  offline: 'Offline',
  late: 'Late-game upgrades',
};

/** 0.05 → "5%", 0.125 → "12.5%" */
const percent = (value: number): string => `${Math.round(value * 1000) / 10}%`;
const times = (value: number): string => `×${formatMultiplier(value)}`;
const onOff = (on: boolean): string => (on ? 'On' : 'Off');
/** The share taken off a price base, from the discounted base the effects hold */
const discount = (discounted: number, base: number): string => percent(1 - discounted / base);

export interface UpgradeText {
  name: string;
  /** The value this upgrade sets, as shown in its row */
  value: (effects: UpgradeEffects) => string;
}

export const UPGRADE_TEXTS: Readonly<Record<UpgradeId, UpgradeText>> = {
  lateManualCritMultiplier: {
    name: 'Masterful Critical Hits',
    value: (e) => times(e.manual.critMultiplier),
  },
  lateClickerCritMultiplier: {
    name: 'Masterful Auto-Criticals',
    value: (e) => times(e.auto.critMultiplier),
  },
  lateComboCap: { name: 'Masterful Combo', value: (e) => times(e.comboCap) },
  manualCritChance: { name: 'Critical Hit chance', value: (e) => percent(e.manual.critChance) },
  manualCritMultiplier: {
    name: 'Critical Hit multiplier',
    value: (e) => times(e.manual.critMultiplier),
  },
  manualDoubleChance: { name: 'Double Click chance', value: (e) => percent(e.manual.doubleChance) },
  comboCap: { name: 'Combo cap', value: (e) => times(e.comboCap) },
  clickerInterval: {
    name: 'Clicker interval',
    value: (e) => `${formatMultiplier(e.clickerIntervalSeconds)} s`,
  },
  clickerCritChance: {
    name: 'Clicker Critical Hit chance',
    value: (e) => percent(e.auto.critChance),
  },
  clickerCritMultiplier: {
    name: 'Clicker Critical Hit multiplier',
    value: (e) => times(e.auto.critMultiplier),
  },
  clickerDoubleChance: {
    name: 'Clicker Double Click chance',
    value: (e) => percent(e.auto.doubleChance),
  },
  chickenDoubleBuy: {
    name: '2 chickens from one purchase',
    value: (e) => percent(e.doubleBuyChance.chicken),
  },
  clickerDoubleBuy: {
    name: '2 clickers from one purchase',
    value: (e) => percent(e.doubleBuyChance.clicker),
  },
  chickenDiscount: {
    name: 'Chicken price discount',
    value: (e) => discount(e.priceBase.chicken, BASE_STATS.chickenPriceBase),
  },
  clickerDiscount: {
    name: 'Clicker price discount',
    value: (e) => discount(e.priceBase.clicker, BASE_STATS.clickerPriceBase),
  },
  chickenDoubleMerge: {
    name: '2 chickens from one merge',
    value: (e) => percent(e.doubleMergeChance.chicken),
  },
  clickerDoubleMerge: {
    name: '2 clickers from one merge',
    value: (e) => percent(e.doubleMergeChance.clicker),
  },
  chickenAutoMerge: { name: 'Chicken Auto-Merge', value: (e) => onOff(e.autoMerge.chicken) },
  clickerAutoMerge: { name: 'Clicker Auto-Merge', value: (e) => onOff(e.autoMerge.clicker) },
  offlineLimit: {
    name: 'Offline time limit',
    value: (e) => `${offlineTimeLimitSeconds(e.offlineTier) / 3600} h`,
  },
};
