// Buying and merging during a round (GDD §3.3–§3.7). Actions are pure: they return a new state, or the
// same state object when the action is not possible (not enough eggs, no free slot, nothing to merge).

import { BALANCE, type UnitKind } from './data/balance.js';
import { maxPurchase, priceBase, unitPrice, type MaxPurchase } from './prices.js';
import type { Rng } from './production.js';
import {
  emptyCounts,
  freeSlots,
  isValidLevel,
  maxLevel,
  slotCount,
  totalUnits,
  type LevelCounts,
} from './units.js';

export interface UnitState {
  counts: LevelCounts;
  /** Units bought this round: the n of the price formula. Merges do not change it. */
  bought: number;
}

export interface RoundState {
  eggs: number;
  chicken: UnitState;
  clicker: UnitState;
}

/** A round starts with one Level 1 chicken, so a click never yields 0 eggs (§3.1). */
export function newRound(): RoundState {
  const chickens = [...emptyCounts('chicken')];
  chickens[0] = 1;
  return {
    eggs: 0,
    chicken: { counts: chickens, bought: 0 },
    clicker: { counts: emptyCounts('clicker'), bought: 0 },
  };
}

// `base` defaults to the kind's base without discount upgrades; `exponent` is only changed by the balance
// simulation (§7.2).

/** Price shown on the ×1 button. */
export function nextPrice(
  state: RoundState,
  kind: UnitKind,
  base = priceBase(kind),
  exponent: number = BALANCE.priceExponent,
): number {
  return unitPrice(base, state[kind].bought, exponent);
}

/** How many units the Max button buys now, limited by eggs and free slots. */
export function maxBuyCount(
  state: RoundState,
  kind: UnitKind,
  base = priceBase(kind),
  exponent: number = BALANCE.priceExponent,
): MaxPurchase {
  const units = state[kind];
  return maxPurchase(base, units.bought, state.eggs, freeSlots(kind, units.counts), exponent);
}

/** The chance of a bonus unit (§4.1 "2 tavuk çıkma şansı") and the generator that decides it. */
export interface BonusRoll {
  chance: number;
  rng: Rng;
}

/** rng is only called when the chance is above 0, so a player without the upgrade replays the same seed. */
function rolls(bonus: BonusRoll | undefined): boolean {
  return bonus !== undefined && bonus.chance > 0 && bonus.rng() < bonus.chance;
}

function addLevel1(state: RoundState, kind: UnitKind, purchase: MaxPurchase): RoundState {
  if (purchase.count === 0) return state;
  const units = state[kind];
  const counts = [...units.counts];
  counts[0] = (counts[0] ?? 0) + purchase.count;
  return {
    ...state,
    eggs: state.eggs - purchase.cost,
    [kind]: { counts, bought: units.bought + purchase.count },
  };
}

/**
 * The ×1 button: buys one Level 1 unit if the eggs and a free slot allow it. With a bonus roll the purchase
 * may bring a second Level 1 unit if a slot is free; it counts as one purchase for the price (§3.6).
 */
export function buyOne(
  state: RoundState,
  kind: UnitKind,
  base = priceBase(kind),
  exponent: number = BALANCE.priceExponent,
  bonus?: BonusRoll,
): RoundState {
  const free = freeSlots(kind, state[kind].counts);
  const bought = addLevel1(
    state,
    kind,
    maxPurchase(base, state[kind].bought, state.eggs, Math.min(1, free), exponent),
  );
  if (bought === state || free < 2 || !rolls(bonus)) return bought;
  const counts = [...bought[kind].counts];
  counts[0] = (counts[0] ?? 0) + 1;
  return { ...bought, [kind]: { ...bought[kind], counts } };
}

/**
 * The Max button without auto-merge: buys as many Level 1 units as the eggs and free slots allow. With a bonus
 * chance (§4.1) every purchase rolls its own chance of a second unit, which fills a slot, so it buys one at a time
 * as `buyOne` does; without one it is a single batch and never calls the rng.
 */
export function buyMax(
  state: RoundState,
  kind: UnitKind,
  base = priceBase(kind),
  exponent: number = BALANCE.priceExponent,
  bonus?: BonusRoll,
): RoundState {
  if (bonus === undefined || bonus.chance <= 0) {
    return addLevel1(state, kind, maxBuyCount(state, kind, base, exponent));
  }
  let current = state;
  for (;;) {
    const next = buyOne(current, kind, base, exponent, bonus);
    if (next === current) return current;
    current = next;
  }
}

/** Every merge that the counts allow, lowest level first, without bonus rolls. Returns the number of merges. */
function mergeAll(counts: number[]): number {
  let merges = 0;
  for (let level = 0; level < counts.length - 1; level++) {
    const groups = Math.floor((counts[level] ?? 0) / BALANCE.mergeInputCount);
    if (groups === 0) continue;
    counts[level] = (counts[level] ?? 0) - groups * BALANCE.mergeInputCount;
    counts[level + 1] = (counts[level + 1] ?? 0) + groups;
    merges += groups;
  }
  return merges;
}

/**
 * How many Level 1 units a full coop or clicker ring buys at once so that they merge and the units fit again: the
 * fewest that do, or 0 when the places are free, a merge is possible or every unit is at the top level (§3.4, §3.7;
 * issues #526, #529). Most of the time it is 1 to 3; the last top-level units need more, as a Level 5 clicker is
 * made of 81 Level 1 units. The lower levels hold fewer than 3 units each, so only a carry into a level frees places:
 * the candidates are the amounts that carry the levels below `j` into level `j`.
 */
export function buyIntoMergeCount(state: RoundState, kind: UnitKind): number {
  const counts = state[kind].counts;
  const capacity = slotCount(kind);
  if (totalUnits(counts) < capacity) return 0;
  const top = counts.length - 1;
  if (counts.slice(0, top).some((count) => (count ?? 0) >= BALANCE.mergeInputCount)) return 0;
  let below = 0;
  let step = 1;
  for (let level = 0; level < top; level++) {
    below += (counts[level] ?? 0) * step;
    step *= BALANCE.mergeInputCount;
    const count = step - below;
    const after = [...counts];
    after[0] = (after[0] ?? 0) + count;
    mergeAll(after);
    if (totalUnits(after) <= capacity) return count;
  }
  return 0;
}

/** Whether a full coop can buy into a merge; the eggs are checked by `buyIntoMerge`. */
export function canBuyIntoMerge(state: RoundState, kind: UnitKind): boolean {
  return buyIntoMergeCount(state, kind) > 0;
}

/** What the `buyIntoMergeCount` units cost together: the next prices of the curve, each counted as a purchase. */
export function buyIntoMergePrice(
  state: RoundState,
  kind: UnitKind,
  base = priceBase(kind),
  exponent: number = BALANCE.priceExponent,
): number {
  return pricesFrom(state[kind].bought, buyIntoMergeCount(state, kind), base, exponent);
}

function pricesFrom(n: number, count: number, base: number, exponent: number): number {
  let cost = 0;
  for (let i = 0; i < count; i++) cost += unitPrice(base, n + i, exponent);
  return cost;
}

/**
 * The Buy button of a full coop when `canBuyIntoMerge`: buys the `buyIntoMergeCount` Level 1 units at the usual
 * prices, all or none, and merges them at once, also without the auto-merge upgrade, so the places are never
 * exceeded. No bonus rolls: a second unit from a purchase or a merge could break the places. Returns the merges for
 * the all-time counter; the same state object when it is not possible.
 */
export function buyIntoMerge(
  state: RoundState,
  kind: UnitKind,
  base = priceBase(kind),
  exponent: number = BALANCE.priceExponent,
): { state: RoundState; merges: number } {
  const count = buyIntoMergeCount(state, kind);
  if (count === 0) return { state, merges: 0 };
  const units = state[kind];
  const cost = pricesFrom(units.bought, count, base, exponent);
  if (cost > state.eggs) return { state, merges: 0 };
  const counts = [...units.counts];
  counts[0] = (counts[0] ?? 0) + count;
  const merges = mergeAll(counts);
  return {
    state: { ...state, eggs: state.eggs - cost, [kind]: { counts, bought: units.bought + count } },
    merges,
  };
}

/** Whether the Merge button of row `level` (Level 2+) is active: 3 units of the level below exist. */
export function canMerge(state: RoundState, kind: UnitKind, level: number): boolean {
  return (
    level >= 2 &&
    isValidLevel(kind, level) &&
    (state[kind].counts[level - 2] ?? 0) >= BALANCE.mergeInputCount
  );
}

/**
 * One press of the Merge button of row `level`: 3 units of level − 1 become 1 unit of `level`. Free. A bonus
 * roll can make it 2 units; there is always a slot for the second, as the merge frees 2.
 */
export function mergeUnits(
  state: RoundState,
  kind: UnitKind,
  level: number,
  bonus?: BonusRoll,
): RoundState {
  if (!canMerge(state, kind, level)) return state;
  const units = state[kind];
  const counts = [...units.counts];
  counts[level - 2] = (counts[level - 2] ?? 0) - BALANCE.mergeInputCount;
  counts[level - 1] = (counts[level - 1] ?? 0) + (rolls(bonus) ? 2 : 1);
  return { ...state, [kind]: { ...units, counts } };
}

/**
 * Auto-merge upgrade (§3.5): every possible merge, lowest level first, so merges chain upward. Returns the
 * number of merges for the all-time merge counter; the same state object when there was nothing to merge.
 */
export function autoMerge(
  state: RoundState,
  kind: UnitKind,
  bonus?: BonusRoll,
): { state: RoundState; merges: number } {
  let current = state;
  let merges = 0;
  for (let level = 2; level <= maxLevel(kind); level++) {
    while (canMerge(current, kind, level)) {
      current = mergeUnits(current, kind, level, bonus);
      merges += 1;
    }
  }
  return { state: current, merges };
}

/** The two chances of §4.1 for one kind: 2 units from a purchase and 2 units from a merge. Either may be missing. */
export interface BonusRolls {
  buy?: BonusRoll;
  merge?: BonusRoll;
}

/**
 * The Max button with the auto-merge upgrade (§3.6): buy, merge, buy again while the eggs last. Merging is free and
 * does not change the purchase count n, so the free places are the only other limit, and every merge makes room
 * again. It buys one unit at a time on a local copy of the counts and merges everything after each purchase, the
 * way `autoMerge` does, until the eggs run out or the places are full of units that no longer merge (top level).
 * Up to ~10^6 purchases fit in 50 places, so it avoids copying the state per merge. `bought` and `merges` are for
 * the caller's counters; the same state object when nothing was bought.
 *
 * With bonus chances (§4.1) it draws in the order of buying one at a time and calling `autoMerge` after each
 * purchase: a purchase rolls its second unit when a free place is left, then every merge rolls, lowest level first.
 * A bonus unit never counts for n. Without chances the rng is never called.
 */
export function buyMaxAutoMerge(
  state: RoundState,
  kind: UnitKind,
  base = priceBase(kind),
  exponent: number = BALANCE.priceExponent,
  bonus: BonusRolls = {},
): { state: RoundState; bought: number; merges: number } {
  const units = state[kind];
  // Refuses bad eggs and a bad base like the Max button without auto-merge
  maxPurchase(base, units.bought, state.eggs, 0, exponent);
  const counts = [...units.counts];
  const capacity = slotCount(kind);
  let total = totalUnits(counts);
  let eggs = state.eggs;
  let n = units.bought;
  let bought = 0;
  let merges = 0;
  for (;;) {
    if (total >= capacity) {
      // A full coop buys the units that merge and make room, at once and without bonus rolls (#526)
      const full: RoundState = { ...state, eggs, [kind]: { counts, bought: n } };
      const count = buyIntoMergeCount(full, kind);
      const cost = pricesFrom(n, count, base, exponent);
      if (count === 0 || cost > eggs) break;
      eggs -= cost;
      n += count;
      bought += count;
      counts[0] = (counts[0] ?? 0) + count;
      merges += mergeAll(counts);
      total = totalUnits(counts);
      continue;
    }
    const price = unitPrice(base, n, exponent);
    if (price > eggs) break;
    eggs -= price;
    n += 1;
    bought += 1;
    counts[0] = (counts[0] ?? 0) + 1;
    total += 1;
    // The second unit needs a free place besides the one bought, as in `buyOne`
    if (total < capacity && rolls(bonus.buy)) {
      counts[0] += 1;
      total += 1;
    }
    // Lowest level first; the top level never merges
    for (let level = 0; level < counts.length - 1; level++) {
      const groups = Math.floor((counts[level] ?? 0) / BALANCE.mergeInputCount);
      if (groups === 0) continue;
      let made = groups;
      if (bonus.merge !== undefined) {
        made = 0;
        for (let g = 0; g < groups; g++) made += rolls(bonus.merge) ? 2 : 1;
      }
      counts[level] = (counts[level] ?? 0) - groups * BALANCE.mergeInputCount;
      counts[level + 1] = (counts[level + 1] ?? 0) + made;
      total -= groups * BALANCE.mergeInputCount - made;
      merges += groups;
    }
  }
  if (bought === 0) return { state, bought, merges };
  return { state: { ...state, eggs, [kind]: { counts, bought: n } }, bought, merges };
}
