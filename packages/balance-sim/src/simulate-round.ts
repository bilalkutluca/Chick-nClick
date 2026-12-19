// One round played by the simulated player (GDD §7.2) in one-second steps. Clicks, purchases and merges all go
// through the shared formulas and actions; this file only decides what the player presses.

import {
  BALANCE,
  UPGRADE_IDS,
  autoClick,
  autoClickRate,
  autoMerge,
  buyIntoMerge,
  buyIntoMergeCount,
  buyIntoMergePrice,
  buyOne,
  canBuyIntoMerge,
  buyUpgrade,
  canMerge,
  clickValue,
  comboFillAfterClick,
  comboFillAfterDecay,
  comboMultiplier,
  expectedClickMultiplier,
  freeSlots,
  gainXp,
  highestLevel,
  manualClick,
  maxLevel,
  mergeUnits,
  newPlayerProgress,
  newRound,
  nextPrice,
  nextUpgradeCost,
  prestigeGain,
  prestigeMultiplier,
  totalPower,
  unitPower,
  upgradeEffects,
  type BonusRoll,
  type ClickStats,
  type PlayerProgress,
  type Rng,
  type RoundState,
  type UnitKind,
  type UpgradeId,
} from '@chicken-farm/shared';
import type { SimConfig } from './model.js';

const KINDS: readonly UnitKind[] = ['chicken', 'clicker'];

export interface RoundOptions {
  /** One stream runs through the whole run, so a seed replays every round exactly */
  rng: Rng;
  /** Progress carried into the round; its prestige points set the multiplier (§4.2). Default: a new player */
  player?: PlayerProgress;
  /** The round ends when the highest chicken reaches this level; Level 6 allows prestige (§4.2) */
  targetLevel?: number;
  /** With eMin set, the round also waits until prestigeGain >= minPrestigePoints (prestige policy, #139) */
  eMin?: number;
  minPrestigePoints?: number;
  maxSeconds?: number;
  /** Eggs to watch for: eggMarkSeconds is the first second the round's eggsEarned reaches it (§4.2). Only measures */
  eggMark?: number;
}

export interface RoundResult {
  /** Seconds until the highest chicken first reached Level L, at index L − 1; null if it never did */
  chickenLevelSeconds: (number | null)[];
  clickerLevelSeconds: (number | null)[];
  /** Seconds until targetLevel, or null when maxSeconds ran out first */
  seconds: number | null;
  /** Seconds until eggsEarned first reached the eggMark; null without a mark or when it was never reached */
  eggMarkSeconds: number | null;
  /** Every egg earned in the round (its XP), split into manual clicks and auto-clickers (§7.2) */
  eggsEarned: number;
  manualEggs: number;
  autoEggs: number;
  mergePresses: number;
  /** Merges done by the auto-merge upgrades (§3.5) */
  autoMerges: number;
  /** Every upgrade tier bought this round, with the second it was bought in */
  upgradesBought: UpgradePurchase[];
  final: RoundState;
  /** XP and golden eggs at the end of the round */
  player: PlayerProgress;
  /** The coop or the clicker ring was full with no way to improve a unit at some point (§3.4, §3.7) */
  locked: boolean;
}

export interface UpgradePurchase {
  second: number;
  id: UpgradeId;
  tier: number;
}

const expected = (s: ClickStats): number =>
  expectedClickMultiplier(s.critChance, s.critMultiplier, s.doubleChance);

function canMergeAny(state: RoundState, kind: UnitKind): boolean {
  for (let level = 2; level <= maxLevel(kind); level++)
    if (canMerge(state, kind, level)) return true;
  return false;
}

/**
 * Full with nothing to merge and no purchase that merges into room, while a unit is below the top level: the
 * player could never improve it (§3.4, §3.7; #526, #529)
 */
function isLocked(state: RoundState, kind: UnitKind): boolean {
  const counts = state[kind].counts;
  return (
    freeSlots(kind, counts) === 0 &&
    !canMergeAny(state, kind) &&
    !canBuyIntoMerge(state, kind) &&
    counts.slice(0, -1).some((count) => count > 0)
  );
}

/** The next upgrade the player works towards: the first unfinished priority step, then the cheapest tier. */
function nextUpgradeToBuy(player: PlayerProgress, config: SimConfig): UpgradeId | null {
  const { upgrades: table } = config;
  const open = (id: UpgradeId): boolean => nextUpgradeCost(player.upgrades, id, table) !== null;
  const step = config.upgradePriority.find((s) => player.upgrades[s.id] < s.tier && open(s.id));
  if (step) return step.id;
  if (!config.spendLeftovers) return null;
  let cheapest: UpgradeId | null = null;
  let cheapestCost = Infinity;
  for (const id of UPGRADE_IDS) {
    const cost = nextUpgradeCost(player.upgrades, id, table) ?? Infinity;
    if (cost < cheapestCost) {
      cheapest = id;
      cheapestCost = cost;
    }
  }
  return cheapest;
}

/** Buys upgrades one tier at a time until the next one costs more golden eggs than the player has (saves). */
function spendGoldenEggs(
  start: PlayerProgress,
  config: SimConfig,
  second: number,
): { player: PlayerProgress; bought: UpgradePurchase[] } {
  const bought: UpgradePurchase[] = [];
  let player = start;
  for (;;) {
    const id = nextUpgradeToBuy(player, config);
    const next = id === null ? player : buyUpgrade(player, id, config.upgrades);
    if (id === null || next === player) return { player, bought };
    bought.push({ second, id, tier: next.upgrades[id] });
    player = next;
  }
}

export function simulateRound(config: SimConfig, options: RoundOptions): RoundResult {
  if (config.manualClicksPerSecond > BALANCE.maxManualClicksPerSecond) {
    throw new RangeError(
      `the game counts at most ${BALANCE.maxManualClicksPerSecond} manual clicks per second`,
    );
  }
  const { rng, eMin } = options;
  const target = options.targetLevel ?? BALANCE.prestigeChickenLevel;
  if (eMin !== undefined) {
    if (!Number.isFinite(eMin) || eMin <= 0) throw new RangeError('eMin must be finite and > 0');
    // Below the prestige level prestigeGain is always 0, so the round could never end
    if (target < BALANCE.prestigeChickenLevel) {
      throw new RangeError(
        `with eMin the target level must be at least ${BALANCE.prestigeChickenLevel}`,
      );
    }
  }
  const { eggMark } = options;
  if (eggMark !== undefined && !(Number.isFinite(eggMark) && eggMark > 0)) {
    throw new RangeError('eggMark must be finite and > 0');
  }
  const minPoints = options.minPrestigePoints ?? 1;
  let player = options.player ?? newPlayerProgress();
  const multiplier = prestigeMultiplier(player.prestigePoints, config.prestigeBonusPerPoint);
  const maxSeconds = options.maxSeconds ?? 6 * 60 * 60;
  // Every stat the upgrades change; recomputed only when a tier is bought (§4.1)
  let effects = upgradeEffects(player.upgrades, config, config.upgrades);

  let state = newRound();
  let fill = 0;
  let clickCarry = 0;
  let mergeCarry = 0;
  // Auto-clicks owed per clicker level, so a clicker bought mid-interval does not fire at once
  const clickerCarry = new Array<number>(maxLevel('clicker')).fill(0);
  const result: RoundResult = {
    chickenLevelSeconds: new Array<number | null>(maxLevel('chicken')).fill(null),
    clickerLevelSeconds: new Array<number | null>(maxLevel('clicker')).fill(null),
    seconds: null,
    eggMarkSeconds: null,
    eggsEarned: 0,
    manualEggs: 0,
    autoEggs: 0,
    mergePresses: 0,
    autoMerges: 0,
    upgradesBought: [],
    final: state,
    player,
    locked: false,
  };

  const markLevels = (t: number): void => {
    const lists = { chicken: result.chickenLevelSeconds, clicker: result.clickerLevelSeconds };
    for (const kind of KINDS) {
      for (let level = 1; level <= highestLevel(state[kind].counts); level++)
        lists[kind][level - 1] ??= t;
    }
  };

  const mergeBonus = (kind: UnitKind): BonusRoll => ({
    chance: effects.doubleMergeChance[kind],
    rng,
  });

  // With the auto-merge upgrade every possible merge happens by itself (§3.5)
  const mergeByUpgrade = (kind: UnitKind): void => {
    if (!effects.autoMerge[kind]) return;
    const merged = autoMerge(state, kind, mergeBonus(kind));
    state = merged.state;
    result.autoMerges += merged.merges;
  };

  // Golden eggs go to the priority list, then to the cheapest tier; new tiers change every stat from now on
  const buyUpgrades = (t: number): void => {
    const spent = spendGoldenEggs(player, config, t);
    if (spent.bought.length === 0) return;
    player = spent.player;
    result.upgradesBought.push(...spent.bought);
    effects = upgradeEffects(player.upgrades, config, config.upgrades);
    KINDS.forEach(mergeByUpgrade);
  };

  // Eggs per second that one more unit of power adds: the yardstick for every purchase and merge
  const valueOfPower = (kind: UnitKind): number => {
    if (kind === 'clicker') {
      const t = clickValue(state.chicken.counts, multiplier);
      return t * autoClickRate(1, effects.clickerIntervalSeconds) * expected(effects.auto);
    }
    const combo = comboMultiplier(fill, effects.comboCap);
    const manual = config.manualClicksPerSecond * combo * expected(effects.manual);
    const auto =
      autoClickRate(totalPower('clicker', state.clicker.counts), effects.clickerIntervalSeconds) *
      expected(effects.auto);
    return multiplier * (manual + auto);
  };

  // The press that adds the most eggs per second; merging is free and always pays (§3.5)
  const bestMerge = (): { kind: UnitKind; level: number } | null => {
    let best: { kind: UnitKind; level: number } | null = null;
    let bestGain = 0;
    for (const kind of KINDS) {
      if (effects.autoMerge[kind]) continue;
      const value = valueOfPower(kind);
      for (let level = 2; level <= maxLevel(kind); level++) {
        if (!canMerge(state, kind, level)) continue;
        const power = unitPower(kind, level) - BALANCE.mergeInputCount * unitPower(kind, level - 1);
        if (power * value > bestGain) {
          best = { kind, level };
          bestGain = power * value;
        }
      }
    }
    return best;
  };

  // Buys the unit with the most eggs per second per egg; when that one is too expensive the player saves (§3.6)
  const buy = (): void => {
    for (;;) {
      let pick: UnitKind | null = null;
      let pickRatio = 0;
      for (const kind of KINDS) {
        // A full coop or ring buys the units that merge and make room at once (#526)
        const intoMerge = buyIntoMergeCount(state, kind);
        if (freeSlots(kind, state[kind].counts) === 0 && intoMerge === 0) continue;
        const price =
          intoMerge > 0
            ? buyIntoMergePrice(state, kind, effects.priceBase[kind], config.priceExponent) /
              intoMerge
            : nextPrice(state, kind, effects.priceBase[kind], config.priceExponent);
        const ratio = valueOfPower(kind) / price;
        if (ratio > pickRatio) {
          pick = kind;
          pickRatio = ratio;
        }
      }
      if (!pick) return;
      if (canBuyIntoMerge(state, pick)) {
        const next = buyIntoMerge(state, pick, effects.priceBase[pick], config.priceExponent);
        if (next.state === state) return;
        state = next.state;
        result.autoMerges += next.merges;
        continue;
      }
      const bonus = { chance: effects.doubleBuyChance[pick], rng };
      const next = buyOne(state, pick, effects.priceBase[pick], config.priceExponent, bonus);
      if (next === state) return;
      state = next;
      mergeByUpgrade(pick);
    }
  };

  markLevels(0);
  for (let t = 1; t <= maxSeconds; t++) {
    const clickValueT = clickValue(state.chicken.counts, multiplier);
    let earned = 0;

    // Manual clicks (§3.1, §3.2): the bar loses its decay every second and each click fills it a little
    fill = comboFillAfterDecay(fill, 1, config.comboDecayPerSecond);
    clickCarry += config.manualClicksPerSecond;
    while (clickCarry >= 1) {
      clickCarry -= 1;
      fill = comboFillAfterClick(fill, config.comboFillPerClick);
      const combo = comboMultiplier(fill, effects.comboCap);
      const eggs = manualClick(clickValueT, combo, 1, effects.manual, rng).eggs;
      result.manualEggs += eggs;
      earned += eggs;
    }

    // Every auto-clicker clicks once per interval, without combo (§3.7): a level with `count` clickers
    // owes count / interval clicks per second, and a click is made once a whole one is owed
    state.clicker.counts.forEach((count, i) => {
      clickerCarry[i] = count === 0 ? 0 : clickerCarry[i] + count / effects.clickerIntervalSeconds;
      while (clickerCarry[i] >= 1) {
        clickerCarry[i] -= 1;
        const eggs = autoClick(clickValueT, i + 1, 1, effects.auto, rng).eggs;
        result.autoEggs += eggs;
        earned += eggs;
      }
    });
    state = { ...state, eggs: state.eggs + earned };
    result.eggsEarned += earned;
    if (eggMark !== undefined && result.eggMarkSeconds === null && result.eggsEarned >= eggMark) {
      result.eggMarkSeconds = t;
    }
    player = gainXp(player, earned);
    buyUpgrades(t);

    // Merges, the most valuable first, as many as the player presses in a second (§7.2)
    mergeCarry += config.mergePressesPerSecond;
    while (mergeCarry >= 1) {
      const merge = bestMerge();
      if (!merge) break;
      state = mergeUnits(state, merge.kind, merge.level, mergeBonus(merge.kind));
      result.mergePresses += 1;
      mergeCarry -= 1;
    }
    // Presses not used this second are gone
    mergeCarry -= Math.floor(mergeCarry);

    buy();
    markLevels(t);
    if (KINDS.some((kind) => isLocked(state, kind))) result.locked = true;
    const top = highestLevel(state.chicken.counts);
    if (top >= target && (eMin === undefined || prestigeGain(player, top, eMin) >= minPoints)) {
      result.seconds = t;
      break;
    }
  }
  result.final = state;
  result.player = player;
  return result;
}
